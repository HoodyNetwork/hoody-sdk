// The page shown stays until the next page's view is ready, never a blank or a
// skeleton in its place, with a thin pending line while it waits; focus then moves to the new page's title; a left-nav
// link preloads on hover or focus. Idle periods fetch files without evaluating views.
import '../app/fixtures'; // the top bar reads the sample data
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { type ComponentType, type ReactElement, type ReactNode, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import rescueSource from '../../../public/auth/hub-chunk-rescue.js?raw';
import * as core from '@core';
import * as shell from '@core/shell';
import { usePageWarmup } from './AppShell';
import { installStaleChunk, resetStaleChunkForTests, useStaleChunkNotice } from './staleChunk';
import { capture, vgen } from '@core/ctx';
import { holdSecret, type HeldSecret } from '@core/secret';
import { useGo, usePathname, useSearchParam } from '@kit/nav';
import { definePage, type PageManifest } from '@kit/page';
import { buildRouter } from '../app/router';
import { ShownPageWait, useKeepPage } from './pageHost';
import { FIRST_FILES, preloadFirstPage } from '../app/pageChunks';
import { preloadOnIdle, preloadPage, resetAheadForTests, type IdleScheduler } from './preload';

const strings = { title: 'Page', nav: 'Page' } as const;
const titled = (name: string) =>
  function View(): ReactElement {
    return (
      <>
        <h1 data-hub-title tabIndex={-1}>
          {name}
        </h1>
        <p>{`${name} body`}</p>
      </>
    );
  };

/** A page whose view arrives when the test says so; `load` counts the calls. */
function gated(id: string, name: string, order: number) {
  let open: (v: { default: ComponentType }) => void = () => undefined;
  const ready = new Promise<{ default: ComponentType }>((r) => (open = r));
  const load = vi.fn(() => ready);
  const page = definePage({ id, path: `/${id}`, title: 'title', layout: 'settings', load, status: 'ready', sensitive: false, strings: { ...strings, nav: name }, nav: { group: 'main', order, icon: 'apps', label: 'nav' } });
  return { page, load, release: () => open({ default: titled(name) }) };
}
const plain = (id: string, name: string, order: number): PageManifest =>
  definePage({ id, path: `/${id}`, title: 'title', layout: 'settings', load: async () => ({ default: titled(name) }), status: 'ready', sensitive: false, strings: { ...strings, nav: name }, nav: { group: 'main', order, icon: 'apps', label: 'nav' } });

async function open(pages: PageManifest[], path: string, shell = false) {
  const router = buildRouter(pages, { queryClient: new QueryClient(), shell, history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
  await screen.findByRole('heading', { level: 1 });
  const go = async (href: string) => {
    await act(async () => {
      await router.navigate({ href } as never);
    });
  };
  return { router, go };
}
/** The router inside a ShownPageWait the test sets (what the shell's realm link hold provides), in a #hub-main. */
async function openHeld(pages: PageManifest[], path: string) {
  const router = buildRouter(pages, { queryClient: new QueryClient(), shell: false, history: createMemoryHistory({ initialEntries: [path] }) });
  let setWait: (w: ReactNode) => void = () => undefined;
  function Held() {
    const [wait, set] = useState<ReactNode>(null);
    setWait = set;
    return (
      <main id="hub-main">
        <ShownPageWait value={wait}>
          <RouterProvider router={router} />
        </ShownPageWait>
      </main>
    );
  }
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Held />
      </QueryClientProvider>,
    );
    await router.load();
  });
  await screen.findByRole('heading', { level: 1 });
  const go = async (href: string) => {
    await act(async () => {
      await router.navigate({ href } as never);
    });
  };
  const hold = async (w: ReactNode) => {
    await act(async () => {
      setWait(w);
    });
  };
  return { router, go, hold };
}
const slot = (id: string) => document.querySelector(`[data-hub-page="${id}"]`);
const pendingLine = () => document.querySelector('[data-hub-nav-pending]');

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

describe('a page switch keeps the page shown until the next one is ready', () => {
  it('the next view still loading: the page shown stays, no skeleton, a pending line; then the next page shows', async () => {
    const two = gated('two', 'Two', 20);
    const { go } = await open([plain('one', 'One', 10), two.page], '/one');
    await go('/two');
    // The click's page stays drawn and whole while Two's view loads.
    expect(screen.getByRole('heading', { name: 'One' })).toBeInTheDocument();
    expect(screen.getByText('One body')).toBeInTheDocument();
    expect(document.querySelector('[data-skeleton]')).toBeNull();
    expect(slot('two')).toBeNull();
    expect(pendingLine()).not.toBeNull();
    await act(async () => {
      two.release();
    });
    expect(await screen.findByRole('heading', { name: 'Two' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'One' })).toBeNull();
    expect(pendingLine()).toBeNull();
  });

  it('the page left does not render again on the switch: it reads its own last path, and the route moving is no cause', async () => {
    let renders = 0;
    function Counted(): ReactElement {
      renders += 1;
      const path = usePathname();
      return (
        <h1 data-hub-title tabIndex={-1}>
          {`Counted ${path}`}
        </h1>
      );
    }
    const counted = definePage({ id: 'one', path: '/one', title: 'title', layout: 'settings', load: async () => ({ default: Counted }), status: 'ready', sensitive: false, strings });
    const { go } = await open([counted, plain('two', 'Two', 20)], '/one');
    const before = renders;
    await go('/two');
    expect(await screen.findByRole('heading', { name: 'Two' })).toBeInTheDocument();
    expect(renders).toBe(before);
  });

  it('a view already loaded shows at once, with no pending line left behind', async () => {
    const { go } = await open([plain('one', 'One', 10), plain('two', 'Two', 20)], '/one');
    await go('/two');
    expect(await screen.findByRole('heading', { name: 'Two' })).toBeInTheDocument();
    await go('/one');
    expect(screen.getByRole('heading', { name: 'One' })).toBeInTheDocument();
    expect(pendingLine()).toBeNull();
  });

  it('a view loaded ahead draws in the same pass: no skeleton at any moment of the switch', async () => {
    const two = gated('two', 'Two', 20);
    const { go } = await open([plain('one', 'One', 10), two.page], '/one');
    preloadPage(two.page);
    await act(async () => {
      two.release();
    });
    let skeletons = 0;
    const seen = new MutationObserver(() => {
      if (document.querySelector('[data-skeleton]')) skeletons += 1;
    });
    seen.observe(document.body, { childList: true, subtree: true });
    await go('/two');
    seen.disconnect();
    expect(screen.getByRole('heading', { name: 'Two' })).toBeInTheDocument();
    expect(skeletons).toBe(0);
  });

  it('a view that fails to load: the page error shows in its place, nothing waits on it', async () => {
    const bad = definePage({ id: 'bad', path: '/bad', title: 'title', layout: 'settings', load: () => Promise.reject(new Error('chunk gone')), status: 'ready', sensitive: false, strings });
    const { go } = await open([plain('one', 'One', 10), bad], '/one');
    await go('/bad');
    await waitFor(() => expect(slot('bad')).not.toBeNull());
    expect(screen.queryByRole('heading', { name: 'One' })).toBeNull();
    expect(pendingLine()).toBeNull();
    expect(within(slot('bad') as HTMLElement).getByText('This page didn\'t load. Try again in a moment.')).toBeInTheDocument();
  });

  it('with the shell: focus moves to the new page title once its late view shows', async () => {
    const two = gated('two', 'Two', 20);
    const { go } = await open([plain('one', 'One', 10), two.page], '/one', true);
    await go('/two');
    await act(async () => {
      two.release();
    });
    const h = await screen.findByRole('heading', { name: 'Two' });
    await waitFor(() => expect(document.activeElement).toBe(h));
  });
});

describe('a page switch and what the page left still holds', () => {
  it('the view moves with the page drawn: a secret reaching the page left while the next one loads is dropped when the next one draws', async () => {
    let late: () => void = () => undefined;
    let held: HeldSecret | null = null;
    function Minting(): ReactElement {
      const [, setN] = useState(0);
      late = () => {
        held = holdSecret('s3cret-late', capture());
        setN((n) => n + 1);
      };
      return (
        <h1 data-hub-title tabIndex={-1}>
          Minting
        </h1>
      );
    }
    const one = definePage({ id: 'one', path: '/one', title: 'title', layout: 'settings', load: async () => ({ default: Minting }), status: 'ready', sensitive: false, strings: { ...strings, nav: 'One' }, nav: { group: 'main', order: 10, icon: 'apps', label: 'nav' } });
    const two = gated('two', 'Two', 20);
    const { go } = await open([one, two.page], '/one', true);
    const before = vgen();
    await go('/two');
    // The route moved; the page drawn did not: its view has not ended.
    expect(screen.getByRole('heading', { name: 'Minting' })).toBeInTheDocument();
    expect(vgen()).toBe(before);
    await act(async () => {
      late();
    });
    expect(held).not.toBeNull();
    const h = held as unknown as HeldSecret;
    expect(h.reveal(h.ctx)).toBe('s3cret-late');
    await act(async () => {
      two.release();
    });
    expect(await screen.findByRole('heading', { name: 'Two' })).toBeInTheDocument();
    expect(vgen()).toBe(before + 1);
    expect(h.dropped).toBe(true);
    expect(h.reveal(h.ctx)).toBeNull();
  });

  it('a held page whose wait ends before its view loads: the wait stays until the view is ready, no skeleton at any moment', async () => {
    const two = gated('two', 'Two', 20);
    const { go, hold } = await openHeld([plain('one', 'One', 10), two.page], '/one');
    await hold(<p>Waiting for the realm</p>);
    await go('/two');
    expect(screen.getByText('Waiting for the realm')).toBeInTheDocument();
    let skeletons = 0;
    const seen = new MutationObserver(() => {
      if (document.querySelector('[data-skeleton]')) skeletons += 1;
    });
    seen.observe(document.body, { childList: true, subtree: true });
    await hold(null);
    expect(document.querySelector('[data-skeleton]')).toBeNull();
    expect(screen.getByText('Waiting for the realm')).toBeInTheDocument();
    await act(async () => {
      two.release();
    });
    expect(await screen.findByRole('heading', { name: 'Two' })).toBeInTheDocument();
    seen.disconnect();
    expect(skeletons).toBe(0);
    expect(screen.queryByText('Waiting for the realm')).toBeNull();
  });

  it('a held page takes the title focus once its wait ends and it shows', async () => {
    const { go, hold } = await openHeld([plain('one', 'One', 10), plain('two', 'Two', 20)], '/one');
    await hold(<p>Waiting for the realm</p>);
    await go('/two');
    await hold(null);
    const h = await screen.findByRole('heading', { name: 'Two' });
    await waitFor(() => expect(document.activeElement).toBe(h));
  });

  it('a switch to a view still loading leaves React no complaint: the wait goes through use() every render', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const two = gated('two', 'Two', 20);
    const { go } = await open([plain('one', 'One', 10), two.page], '/one');
    await go('/two');
    await act(async () => {
      two.release();
    });
    expect(await screen.findByRole('heading', { name: 'Two' })).toBeInTheDocument();
    const said = errors.mock.calls.map((c) => c.map(String).join(' '));
    errors.mockRestore();
    expect(said.filter((m) => /use\(\)|suspended/i.test(m))).toEqual([]);
  });
});

describe('a page left and come back to before the next one drew (logs page.spec)', () => {
  /** A page that reads its ?v= once, as it mounts (a one-time restore), counts its mounts, and notes every ?v= each
   *  instance renders with (`<mount>:<v>`): a page that saved what it renders with as the view to remember (as Logs
   *  did before its view moved to the address alone) must never render the bare return as its own. */
  function remembering(keep: boolean) {
    const seen = { mounts: 0, reads: [] as string[] };
    function View(): ReactElement {
      useKeepPage(keep);
      const [v] = useSearchParam('v');
      const shown = typeof v === 'string' ? v : '-';
      const [me] = useState(() => (seen.mounts += 1));
      const [atMount] = useState(shown);
      seen.reads.push(`${me}:${shown}`);
      return (
        <h1 data-hub-title tabIndex={-1}>
          {`One ${atMount}`}
        </h1>
      );
    }
    const page = definePage({ id: 'one', path: '/one', title: 'title', layout: 'settings', load: async () => ({ default: View }), status: 'ready', sensitive: false, strings });
    return { page, seen };
  }

  it('is a new visit: it mounts afresh and reads the return as its own first location', async () => {
    const one = remembering(false);
    const two = gated('two', 'Two', 20);
    const { go } = await open([one.page, two.page], '/one?v=a');
    expect(screen.getByRole('heading', { name: 'One a' })).toBeInTheDocument();
    await go('/two');
    // Two's view is still loading: One stays drawn, the same instance.
    expect(screen.getByRole('heading', { name: 'One a' })).toBeInTheDocument();
    await go('/one');
    expect(await screen.findByRole('heading', { name: 'One -' })).toBeInTheDocument();
    expect(one.seen.mounts).toBe(2);
    // The instance left never rendered the bare return as its own (it would save it over the remembered view).
    expect(one.seen.reads.filter((r) => r.startsWith('1:'))).not.toContain('1:-');
    expect(document.querySelector('[data-skeleton]')).toBeNull();
  });

  it('a page kept loaded (useKeepPage) stays as it is: the same instance, never remounted', async () => {
    const one = remembering(true);
    const two = gated('two', 'Two', 20);
    const { go } = await open([one.page, two.page], '/one?v=a');
    await go('/two');
    await go('/one');
    expect(await screen.findByRole('heading', { name: 'One a' })).toBeInTheDocument();
    expect(one.seen.mounts).toBe(1);
    // Drawn for the new visit, the same instance reads the live location again.
    await go('/one?v=c');
    expect(one.seen.reads).toContain('1:c');
  });

  it('a page kept hidden does not render again when the host draws a visit to another page', async () => {
    const one = remembering(true);
    const { go } = await open([one.page, plain('two', 'Two', 20), plain('three', 'Three', 30)], '/one?v=a');
    await go('/two');
    expect(await screen.findByRole('heading', { name: 'Two' })).toBeInTheDocument();
    const before = one.seen.reads.length;
    await go('/three');
    expect(await screen.findByRole('heading', { name: 'Three' })).toBeInTheDocument();
    await go('/two');
    expect(await screen.findByRole('heading', { name: 'Two' })).toBeInTheDocument();
    expect(one.seen.reads.slice(before)).toEqual([]);
  });

  it('a move inside the page shown is no new visit: it keeps its instance', async () => {
    const one = remembering(false);
    const { go } = await open([one.page, plain('two', 'Two', 20)], '/one?v=a');
    await go('/one?v=b');
    expect(screen.getByRole('heading', { name: 'One a' })).toBeInTheDocument();
    expect(one.seen.mounts).toBe(1);
  });
});

describe('page views load ahead of a visit', () => {
  it('a left-nav link loads its page view on focus and on hover, once', async () => {
    // The menu lists the pages it knows: Notes is a row of its strip.
    const two = gated('notes', 'Notes', 20);
    await open([plain('home', 'Home', 10), two.page], '/home', true);
    const link = screen.getAllByRole('link', { name: 'Notes' })[0]!;
    expect(two.load).not.toHaveBeenCalled();
    act(() => link.focus());
    expect(two.load).toHaveBeenCalledTimes(1);
    fireEvent.pointerEnter(link, { pointerType: 'mouse' });
    fireEvent.pointerOver(link, { pointerType: 'mouse' });
    expect(two.load).toHaveBeenCalledTimes(1);
  });

  it('a left-nav link loads its page view on hover', async () => {
    const two = gated('notes', 'Notes', 20);
    await open([plain('home', 'Home', 10), two.page], '/home', true);
    const link = screen.getAllByRole('link', { name: 'Notes' })[0]!;
    fireEvent.pointerEnter(link, { pointerType: 'mouse' });
    fireEvent.pointerOver(link, { pointerType: 'mouse' });
    expect(two.load).toHaveBeenCalledTimes(1);
  });

  it('a failed load is forgotten: the next intent loads again', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ default: titled('X') });
    const p = { load } as unknown as PageManifest;
    preloadPage(p);
    await act(async () => {});
    preloadPage(p);
    expect(load).toHaveBeenCalledTimes(2);
    preloadPage(p);
    expect(load).toHaveBeenCalledTimes(2);
  });

  describe('idle files', () => {
    const makePages = () => ['a', 'b', 'c', 'd', 'e'].map((id, i) => gated(id, id, i));
    let pages = makePages();
    const base = '/auth/hub/assets/';
    const runs: Parameters<IdleScheduler['request']>[0][] = [];
    const idle: IdleScheduler = { request: (run) => runs.push(run), cancel: vi.fn() };
    const tick = (time = 40) => runs.shift()!({ timeRemaining: () => time });
    /** An idle moment on a busy page, and the pause after it. */
    const busyTick = (ms = 1000) => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      try {
        tick();
        vi.advanceTimersByTime(ms);
      } finally {
        vi.useRealTimers();
      }
    };
    /** The quiet time after a busy page or a press has gone by. */
    const later = () => {
      const now = Date.now() + 2001;
      vi.spyOn(Date, 'now').mockImplementation(() => now);
    };
    const requests: { name: string; signal: AbortSignal; finish: (status?: number) => void; read: ReturnType<typeof vi.fn> }[] = [];
    const names = () => requests.map((r) => r.name);
    let stop = () => {};
    function setup(map = true) {
      resetAheadForTests(); // the pages this file imports name their windows, which would come first (partsAhead.test.tsx)
      pages = makePages();
      if (map) {
        const block = document.createElement('script');
        block.id = 'hub-page-chunks';
        block.type = 'application/json';
        block.textContent = JSON.stringify({ base, files: ['a.js', 'b.js', 'c.js', 'd.js', 'e.js', 'd.css', 'shared.js', 'last.js'],
          pages: { a: [0], b: [1, 3], c: [2], d: [3, 5, 6, 7], e: [4], home: [3, 5, 6, 7, 0, 1, 4] } });
        document.head.append(block);
      }
      return vi.spyOn(window, 'fetch').mockImplementation((url, init) => new Promise<Response>((resolve, reject) => {
        if (init?.method === 'HEAD') return resolve(new Response(null, { status: 404 }));
        const read = vi.fn(async () => new ArrayBuffer(1));
        requests.push({ name: String(url).slice(base.length), signal: init!.signal!, read,
          finish: (status = 200) => status ? resolve({ status, ok: status === 200, arrayBuffer: read } as unknown as Response) : reject(new TypeError('offline')) });
      }));
    }
    function begin(map = true) {
      const fetch = setup(map);
      const state = { open: 'c', busy: true };
      const dock = vi.fn();
      stop = preloadOnIdle(pages.map((p) => p.page).reverse(), idle, dock, () => state.open, () => state.busy);
      return { state, dock, cancel: idle.cancel, fetch };
    }
    async function finish(i: number, status = 200) {
      await act(async () => requests[i]!.finish(status));
    }
    afterEach(() => {
      stop();
      resetAheadForTests();
      runs.length = requests.length = 0;
      document.getElementById('hub-page-chunks')?.remove();
      document.querySelectorAll('link[href^="' + base + '"]').forEach((l) => l.remove());
      vi.restoreAllMocks();
    });

    it('waits for reads and idle time, warms Ask first and walks outwards three files at a time', async () => {
      const { state, dock, fetch } = begin();
      const before = document.querySelectorAll('link,script').length;
      busyTick();
      state.busy = false;
      busyTick();
      expect(dock).not.toHaveBeenCalled();
      later();
      tick(2);
      expect(dock).not.toHaveBeenCalled();
      tick();
      expect(dock).toHaveBeenCalledOnce();
      expect(names()).toEqual([]);
      tick();
      expect(document.querySelectorAll('link,script').length).toEqual(before);
      expect(names()).toEqual(['d.js', 'd.css', 'shared.js']);
      expect(fetch).toHaveBeenCalledWith(base + 'd.js', { credentials: 'same-origin', priority: 'low', signal: requests[0]!.signal });
      expect(pages[3]!.load).not.toHaveBeenCalled();
      let release!: () => void;
      requests[0]!.read.mockReturnValueOnce(new Promise<void>((resolve) => { release = resolve; }));
      await finish(0);
      expect(names()).toHaveLength(3);
      await act(async () => release());
      expect(names().at(-1)).toBe('last.js');
      for (const i of [1, 2, 3]) await finish(i);
      for (const file of ['b.js', 'e.js', 'a.js']) {
        tick();
        expect(names().at(-1)).toBe(file);
        await finish(requests.length - 1);
      }
      expect(names()).toHaveLength(7);
      for (const r of requests) expect(r.read).toHaveBeenCalledOnce();
    });

    it('loads Home before the neighbours, however far down the open page is, and not when it is open', async () => {
      setup();
      const menu = [...pages.map((p) => p.page), gated('home', 'Home', -1).page];
      let open = 'e';
      stop = preloadOnIdle(menu, idle, undefined, () => open);
      tick();
      expect(names()).toEqual(['d.js', 'd.css', 'shared.js']);
      stop();
      resetAheadForTests();
      runs.length = requests.length = 0;
      open = 'home';
      stop = preloadOnIdle(menu, idle, undefined, () => open);
      tick();
      expect(names()).toEqual(['a.js']);
    });

    it.each(['phone', 'mobile data', 'desktop'])('loads only the tab bar\'s pages on a phone or mobile data, all on a desktop: %s', async (where) => {
      setup();
      // Open Ask hides the bar: a phone stays a phone.
      document.body.innerHTML = '<nav data-hub-tabbar hidden><a href="#/a">A</a><a href="#/e">E</a><button>More</button></nav>';
      const media = window.matchMedia;
      window.matchMedia = ((query: string) => ({ matches: where === 'phone' && query === '(width < 768px)' })) as typeof window.matchMedia;
      if (where === 'mobile data') Object.defineProperty(navigator, 'connection', { configurable: true, value: { type: 'cellular', effectiveType: '4g' } });
      try {
        stop = preloadOnIdle(pages.map((p) => p.page), idle, undefined, () => 'c');
        for (let i = 0; i < 20; i++) {
          if (runs.length) tick();
          for (let r = 0; r < requests.length; r++) await finish(r);
        }
        expect(names().sort()).toEqual(where === 'desktop' ? ['a.js', 'b.js', 'd.css', 'd.js', 'e.js', 'last.js', 'shared.js'] : ['a.js', 'e.js']);
        expect(runs).toHaveLength(0);
      } finally {
        window.matchMedia = media;
        Reflect.deleteProperty(navigator, 'connection');
        document.body.innerHTML = '';
      }
    });

    it('without the idle signal (Safari) a timer loads ahead', () => {
      setup();
      vi.stubGlobal('requestIdleCallback', undefined);
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      try {
        stop = preloadOnIdle(pages.map((p) => p.page), undefined, undefined, () => 'c');
        expect(names()).toEqual([]);
        vi.advanceTimersByTime(1500);
        expect(names()).toEqual(['d.js', 'd.css', 'shared.js']);
      } finally {
        vi.useRealTimers();
        vi.unstubAllGlobals();
      }
    });

    it('pauses on a move and chooses again from the new page', async () => {
      const { state } = begin();
      state.busy = false;
      tick(); tick();
      state.open = 'b';
      state.busy = true;
      for (const i of [0, 1, 2]) await finish(i);
      busyTick();
      expect(names()).toHaveLength(3);
      state.busy = false;
      later();
      tick();
      expect(names().at(-1)).toBe('last.js');
      await finish(3);
      tick();
      expect(names().at(-1)).toBe('c.js');
    });

    it('hands a partially fetched view to intent once and skips files linked during its import', async () => {
      begin().state.busy = false;
      tick(); tick();
      const d = pages[3]!;
      d.load.mockImplementationOnce(() => {
        const link = document.createElement('link');
        link.href = base + 'last.js';
        document.head.append(link);
        return Promise.resolve({ default: titled('d') });
      });
      preloadPage(d.page);
      preloadPage(d.page);
      await finish(0);
      expect(names()).toEqual(['d.js', 'd.css', 'shared.js']);
      expect(d.load).toHaveBeenCalledOnce();
    });

    it('shares pending files with unrestricted Home intent and aborts all on unmount', () => {
      begin().state.busy = false;
      tick(); tick();
      const home = gated('home', 'Home', 0);
      preloadPage(home.page);
      preloadPage(home.page);
      expect(home.load).toHaveBeenCalledOnce();
      expect(names()).toEqual(['d.js', 'd.css', 'shared.js', 'last.js', 'a.js', 'b.js', 'e.js']);
      stop();
      expect(new Set(requests.map((r) => r.signal)).size).toBe(1);
      expect(requests[0]!.signal.aborted).toBe(true);
    });

    it('a network failure leaves the visit free to open the page', async () => {
      begin().state.busy = false;
      tick(); tick();
      await finish(0, 0);
      expect(names().at(-1)).toBe('last.js');
      const d = pages[3]!;
      d.release();
      const { go } = await open([plain('c', 'C', 2), d.page], '/c');
      await go('/d');
      expect(await screen.findByRole('heading', { name: 'd' })).toBeInTheDocument();
    });

    it('stops after three consecutive failures across sections', async () => {
      begin().state.busy = false;
      tick(); tick();
      for (const [i, status] of [500, 200, 0, 503].entries()) await finish(i, status);
      tick();
      await finish(4, 0);
      expect(runs).toHaveLength(0);
      preloadPage(gated('home', 'Home', 0).page);
      expect(names()).toHaveLength(5);
    });

    it('a missing idle asset silently ends fetching until reload, then a failed visit shows one notice', async () => {
      const add = vi.spyOn(window, 'addEventListener');
      new Function(rescueSource as string)();
      const handler = add.mock.calls.find(([type]) => type === 'error')![1]!;
      const uninstall = installStaleChunk();
      const notices: string[] = [];
      const notice = renderHook(() => {
        const value = useStaleChunkNotice();
        if (value) notices.push(value);
      });
      try {
        const { state, fetch } = begin();
        state.busy = false;
        tick(); tick();
        await act(async () => {
          document.querySelector('link[href^="' + base + '"]')?.dispatchEvent(new Event('error'));
          requests[0]?.finish(404);
        });
        expect(notices).toEqual([]);
        expect(fetch).toHaveBeenCalledTimes(3);
        expect(requests[1]!.signal.aborted).toBe(true);
        stop();
        stop = preloadOnIdle(pages.map((p) => p.page), idle);
        if (runs.length) tick();
        preloadPage(gated('home', 'Home', 0).page);
        expect(fetch).toHaveBeenCalledTimes(3);
        const d = pages[3]!;
        d.load.mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module: ' + base + 'd.js'));
        function From() {
          const go = useGo();
          return <h1><button onClick={() => go(d.page.path)}>{d.page.id}</button></h1>;
        }
        await open([{ ...plain('c', 'C', 2), load: async () => ({ default: From }) }, d.page], '/c');
        fireEvent.click(screen.getByRole('button', { name: 'd' }));
        await waitFor(() => expect(notices).toEqual(['updated']));
        expect(fetch.mock.calls.filter(([, init]) => init?.method === 'HEAD')).toHaveLength(1);
      } finally {
        notice.unmount();
        uninstall();
        window.removeEventListener('error', handler, true);
        document.documentElement.removeAttribute('data-hub-chunks');
        resetStaleChunkForTests();
      }
    });

    it('waits for first data, allows refresh, and stops on lock or sign-out', async () => {
      setup();
      const session = { ...shell.snapshot(), account: 'account', loggingOut: false };
      vi.spyOn(core, 'useCore').mockReturnValue(session);
      vi.spyOn(shell, 'snapshot').mockReturnValue(session);
      const lock = vi.spyOn(shell, 'useLocked').mockReturnValue(false);
      vi.spyOn(shell, 'isLocked').mockImplementation(() => lock());
      const menu = pages.map((p) => p.page);
      document.body.innerHTML = '<div data-hub-page="a"></div>';
      const queryKey = ['warmup'];
      const read = () => core.queryClient.fetchQuery({ queryKey, queryFn: () => new Promise<string>(() => {}) });
      void read().catch(() => {});
      const { rerender, unmount } = renderHook(() => usePageWarmup(menu, idle));
      try {
        busyTick(); busyTick();
        expect(names()).toEqual([]);
        await core.queryClient.cancelQueries({ queryKey });
        core.queryClient.setQueryData(queryKey, 'ready');
        void read().catch(() => {});
        later();
        tick(); tick();
        if (!requests.length) tick();
        expect(names()).toEqual(['b.js', 'd.js']);
        const first = requests[0]!;
        lock.mockReturnValue(true);
        rerender();
        expect(first.signal.aborted).toBe(true);
        lock.mockReturnValue(false);
        rerender();
        tick(); tick();
        if (requests.length === 2) tick();
        expect(names()).toEqual(['b.js', 'd.js', 'b.js', 'd.js']);
        expect(requests[2]!.signal.aborted).toBe(false);
        session.loggingOut = true;
        rerender();
        expect(requests[2]!.signal.aborted).toBe(true);
      } finally {
        unmount();
        core.queryClient.removeQueries({ queryKey });
      }
    });

    it.each(['pointerDown', 'keyDown'] as const)('a press (%s) gives up files on their way and asks for them again once it is quiet', async (press) => {
      begin().state.busy = false;
      tick(); tick();
      await finish(0);
      expect(names()).toEqual(['d.js', 'd.css', 'shared.js', 'last.js']);
      fireEvent[press](document.body);
      expect(requests.slice(1).every((r) => r.signal.aborted)).toBe(true);
      await act(async () => { for (const r of requests.slice(1)) r.finish(0); });
      busyTick();
      expect(names()).toHaveLength(4);
      later();
      tick();
      expect(names().slice(4)).toEqual(['d.css', 'shared.js', 'last.js']);
      expect(requests.at(-1)!.signal.aborted).toBe(false);
    });

    it('the opened page\'s own files come a few at a time, more once the menu stands, and stop when another page is opened', () => {
      setup();
      const block = document.getElementById('hub-page-chunks')!;
      const files = Array.from({ length: 20 }, (_, i) => `f${i}.js`);
      block.textContent = JSON.stringify({ base, files, pages: { a: files.map((_, i) => i) } });
      const links = () => [...document.querySelectorAll<HTMLLinkElement>('link[href^="' + base + '"]')];
      const nav = document.createElement('nav');
      nav.innerHTML = '<a href="#/a">a</a>';
      window.location.hash = '#/a';
      try {
        preloadFirstPage(pages.map((p) => p.page));
        expect(links()).toHaveLength(FIRST_FILES.beforeMenu);
        expect(links()[0]!.fetchPriority).toBe('low');
        links()[0]!.dispatchEvent(new Event('load'));
        links()[1]!.dispatchEvent(new Event('error'));
        expect(links()).toHaveLength(FIRST_FILES.beforeMenu + 2);
        document.body.append(nav);
        links()[2]!.dispatchEvent(new Event('load'));
        expect(links()).toHaveLength(3 + FIRST_FILES.after);
        window.location.hash = '#/b';
        links()[3]!.dispatchEvent(new Event('load'));
        expect(links()).toHaveLength(3 + FIRST_FILES.after);
      } finally {
        nav.remove();
        window.location.hash = '';
      }
    });

    it('asks a busy page once a second, not at every idle moment, and never after it stops', () => {
      setup();
      const busy = vi.fn(() => true);
      stop = preloadOnIdle(pages.map((p) => p.page), idle, undefined, () => undefined, busy);
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      try {
        const idleFor = (ms: number) => {
          for (let t = 0; t < ms; t += 50) {
            if (runs.length) tick();
            vi.advanceTimersByTime(50);
          }
        };
        idleFor(10_000);
        expect(busy).toHaveBeenCalledTimes(10);
        tick();
        stop();
        idleFor(5000);
        expect(busy).toHaveBeenCalledTimes(11);
        expect(names()).toEqual([]);
      } finally {
        vi.useRealTimers();
      }
    });

    it('cancels queued work and ignores late delivery', () => {
      const { cancel, dock } = begin();
      stop();
      expect(cancel).toHaveBeenCalledWith(1);
      tick();
      expect(dock).not.toHaveBeenCalled();
      expect(runs).toHaveLength(0);
    });

    it('waits while hidden and resumes once', () => {
      const { state, dock } = begin();
      state.busy = false;
      const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      tick();
      expect(dock).not.toHaveBeenCalled();
      expect(runs).toHaveLength(0);
      visibility.mockReturnValue('visible');
      document.dispatchEvent(new Event('visibilitychange'));
      tick();
      expect(dock).toHaveBeenCalledOnce();
    });

    it('leaves only the dock without a map and skips even that on 2g', () => {
      begin(false).state.busy = false;
      tick();
      expect(runs).toHaveLength(0);
      stop();
      Object.defineProperty(navigator, 'connection', { configurable: true, value: { effectiveType: '2g' } });
      try {
        begin();
        expect(runs).toHaveLength(0);
      } finally {
        Reflect.deleteProperty(navigator, 'connection');
      }
    });
  });

  it('cancels the pending resume if the shell unmounts while hidden', () => {
    const request = vi.fn<IdleScheduler['request']>(() => 42);
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    try {
      const stop = preloadOnIdle([], { request, cancel: vi.fn() }, vi.fn());
      expect(request).not.toHaveBeenCalled();
      stop();
      state.mockReturnValue('visible');
      document.dispatchEvent(new Event('visibilitychange'));
      expect(request).not.toHaveBeenCalled();
    } finally {
      state.mockRestore();
    }
  });
});
