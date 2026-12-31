// Reset to the default Hub, and the shell boundaries that keep it reachable.
// - ?hub-theme=default before `#` and inside the hash route's own query: the flag is set, only that field leaves the
//   address (the route, its query and the other fields stay), nothing is stored;
// - no themed read at module load (shell/prefs.ts reads in startPrefs, after the flag);
// - first paint under the field (public/auth/fouc.js): the default look, not the saved one;
// - across sign-in: the boot gate's redirect, keepHubState (the in-memory flag) and the OAuth allowlist carry it;
// - a themed shell that throws: FULL's shell with a fresh controller; FULL's that throws: the bare page with Reset;
// - the Reset part in its own boundary; a Composed page's arrangement that throws: FULL's arrangement.
// Not here yet (no theme pipeline in the shell): a made `ref`, a page-only choice and an open preview outranked by
// the flag; a theme with nav.more "none"; an empty Home.
import '@app/fixtures';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { definePage, type PageManifest } from '@kit/page';
import foucSource from '../../../public/auth/fouc.js?raw';
import gateSource from '../../../public/auth/hub-boot-gate.js?raw';
import sharedSource from '../../../public/auth/shared.js?raw';
import { buildPageRouter } from '../app/pageRouter';
import { installShared } from '../core/session';
import { loadShared, signIn } from '../core/test/env';
import { AppShell } from './AppShell';
import { buildSimple, FULL_SHELL } from '@kit/theme/v3/documents';
import { canonicalText, readReadyMade } from '@kit/theme/v3/read';
import { fullDocument, shellOf } from './grid/shellGrid';
import { keepHubState } from './hubUrl';
import { __resetLoadSeams, adoptResetParam, isResetLoad, readResetParam, resetHref } from './resetLoad';
import { BarePage, ComposedBoundary, ResetPart, ShellBoundaries } from './shellBoundary';
import strings from './strings.en.json';

vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

const root = document.documentElement;

/** Simple with a sidebar that starts open on tablets (Full's starts folded, so the grid says which one is drawn), read by
 *  the v3 reader like any theme. */
function simpleShell() {
  const doc = JSON.parse(canonicalText(buildSimple()));
  doc.layout.shell = JSON.parse(JSON.stringify(FULL_SHELL));
  doc.layout.shell.tiers.tablet.railDefault = 'expanded';
  const r = readReadyMade(canonicalText(doc));
  if (!r.ok) throw new Error(`simple refused: ${r.code}`);
  return shellOf(r.value);
}

function setViewport(w: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
  vi.stubGlobal('matchMedia', (q: string) => {
    const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
    return {
      matches: m ? (m[1] === '<' ? w < Number(m[2]) : w >= Number(m[2])) : false,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    };
  });
}

const storageSnapshot = () => JSON.stringify([Object.entries(localStorage).sort(), Object.entries(sessionStorage).sort()]);

beforeEach(() => {
  __resetLoadSeams.set(false);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  root.removeAttribute('data-hx-look');
  root.removeAttribute('data-hx-hl');
  root.classList.remove('hub-boot-away');
  root.style.visibility = '';
  delete (window as { HubBootGate?: unknown }).HubBootGate;
  history.replaceState(null, '', '/');
  __resetLoadSeams.set(false);
});

/** Addresses the runtime, the first paint and the sign-in gate must all read alike. */
const ONE_ANSWER: Array<[route: string, reset: boolean]> = [
  ['#/keys?hub-theme=default', true],
  ['#/keys??hub-theme=default', true],
  ['#/keys???hub-theme=default', false],
  ['#/keys?a=1&hub%2Dtheme=default', true],
  ['#/keys?hub-theme=default&hub-theme=default', true],
  ['#/keys?hub-theme=default#plans', true],
  ['#/keys#plans?hub-theme=default', false],
  ['#/keys?hub-theme=Default', false],
  ['#/keys?hub-theme', false],
];

describe('reset: ?hub-theme=default in the address', () => {
  it('before #: only that field leaves; the path, the other fields as typed and the route with its query stay', () => {
    expect(readResetParam('https://h.test/auth/home?hub=v3&hub-theme=default&preview=1#/route?x=1')).toEqual({
      reset: true,
      href: 'https://h.test/auth/home?hub=v3&preview=1#/route?x=1',
    });
    expect(readResetParam('https://h.test/?hub-theme=default#/home')).toEqual({ reset: true, href: 'https://h.test/#/home' });
    // Typed text is kept exactly (no re-encoding of the other fields).
    expect(readResetParam('https://h.test/?a=%20b&hub-theme=default&c').href).toBe('https://h.test/?a=%20b&c');
  });
  it('inside the hash route\'s own query', () => {
    expect(readResetParam('https://h.test/#/home?hub-theme=default')).toEqual({ reset: true, href: 'https://h.test/#/home' });
    expect(readResetParam('https://h.test/?q=1#/home?x=1&hub-theme=default&y=2')).toEqual({ reset: true, href: 'https://h.test/?q=1#/home?x=1&y=2' });
  });
  it('anything else is no reset and leaves the address as it is', () => {
    for (const h of ['https://h.test/?hub-theme=dark', 'https://h.test/?hub-theme=', 'https://h.test/#/home?hub-theme=x', 'https://h.test/?x=hub-theme%3Ddefault'])
      expect(readResetParam(h)).toEqual({ reset: false, href: h });
    // The browser's decoding of the key and value counts.
    expect(readResetParam('https://h.test/?hub%2Dtheme=default').reset).toBe(true);
  });
  it('a route with an anchor of its own: the field before it counts and the anchor stays; the anchor\'s own text never does', () => {
    expect(readResetParam('https://h.test/#/billing?view=plans&hub-theme=default#plans')).toEqual({ reset: true, href: 'https://h.test/#/billing?view=plans#plans' });
    expect(readResetParam('https://h.test/?q=1#/billing?hub-theme=default#a?b=1#c')).toEqual({ reset: true, href: 'https://h.test/?q=1#/billing#a?b=1#c' });
    for (const h of ['https://h.test/#/guide#connect?hub-theme=default', 'https://h.test/#/guide?x=1#connect&hub-theme=default'])
      expect(readResetParam(h)).toEqual({ reset: false, href: h });
  });
  it.each(ONE_ANSWER)('the runtime reads %s as %s', (route, reset) => {
    expect(readResetParam(`https://h.test/${route}`).reset).toBe(reset);
  });
  it('adoptResetParam (main.tsx, before startPrefs): sets the flag, cleans the address with replaceState, stores nothing', () => {
    localStorage.setItem('hub_look_v1', 'aurora');
    history.replaceState({ k: 1 }, '', '/auth/home?hub=v3&hub-theme=default#/computers?x=1');
    const before = storageSnapshot();
    const replace = vi.spyOn(history, 'replaceState');
    expect(adoptResetParam()).toBe(true);
    expect(isResetLoad()).toBe(true);
    expect(replace).toHaveBeenCalledTimes(1);
    expect(location.pathname + location.search + location.hash).toBe('/auth/home?hub=v3#/computers?x=1');
    expect(history.state).toEqual({ k: 1 });
    expect(storageSnapshot()).toBe(before);
  });
  it('the hash form sets the flag too; a plain load does not', () => {
    history.replaceState(null, '', '/#/home?hub-theme=default');
    expect(adoptResetParam()).toBe(true);
    expect(location.hash).toBe('#/home');
    __resetLoadSeams.set(false);
    history.replaceState(null, '', '/?hub=v3#/home');
    const replace = vi.spyOn(history, 'replaceState');
    expect(adoptResetParam()).toBe(false);
    expect(replace).not.toHaveBeenCalled();
  });
  it('resetHref: this page again, as a reset load (route kept, one field)', () => {
    expect(resetHref('https://h.test/auth/home?hub=v3#/keys?x=1')).toBe('https://h.test/auth/home?hub=v3&hub-theme=default#/keys?x=1');
    expect(resetHref('https://h.test/?hub-theme=default#/k')).toBe('https://h.test/?hub-theme=default#/k');
    expect(resetHref('https://h.test/')).toBe('https://h.test/?hub-theme=default');
  });
});

describe('reset: no themed read at module load; the reset load draws the default look', () => {
  it('importing shell/prefs reads no storage; startPrefs after the flag draws the default look and keeps the saved one', async () => {
    vi.resetModules();
    localStorage.setItem('hub_look_v1', 'aurora');
    const get = vi.spyOn(window.localStorage, 'getItem');
    const prefs = await import('./prefs');
    const reset = await import('./resetLoad');
    expect(get).not.toHaveBeenCalled();
    reset.__resetLoadSeams.set(true);
    root.setAttribute('data-hx-look', 'aurora'); // what an older first-paint script drew
    prefs.startPrefs({ fixtures: false, theme: null });
    expect(get).toHaveBeenCalled();
    expect(root.getAttribute('data-hx-look')).toBe('studio');
    expect(localStorage.getItem('hub_look_v1')).toBe('aurora');
    reset.__resetLoadSeams.set(false);
  });
  it('without the flag the saved look is drawn as before', async () => {
    vi.resetModules();
    localStorage.setItem('hub_look_v1', 'aurora');
    const prefs = await import('./prefs');
    prefs.startPrefs({ fixtures: false, theme: null });
    expect(root.getAttribute('data-hx-look')).toBe('aurora');
  });
});

describe('reset: first paint (fouc.js) under the field', () => {
  const paint = (address: string) => {
    history.replaceState(null, '', address);
    new Function(foucSource as string)();
    return [root.getAttribute('data-hx-look'), root.getAttribute('data-hx-hl')];
  };
  beforeEach(() => {
    localStorage.setItem('hub_look_v1', 'aurora');
    localStorage.setItem('hub_hl_v1', 'mint');
  });
  it('the saved look and accent are drawn on a plain load', () => {
    expect(paint('/auth/home#/home')).toEqual(['aurora', 'mint']);
  });
  it('?hub-theme=default (query or hash route) paints the default look, a saved hoody too; nothing is cleared', () => {
    expect(paint('/auth/home?hub-theme=default#/home')).toEqual(['studio', null]);
    root.removeAttribute('data-hx-look');
    root.removeAttribute('data-hx-hl');
    localStorage.setItem('hub_look_v1', 'hoody');
    expect(paint('/auth/home?hub-theme=default#/home')).toEqual(['studio', null]);
    localStorage.setItem('hub_look_v1', 'aurora');
    root.removeAttribute('data-hx-look');
    expect(paint('/auth/home#/home?hub-theme=default')).toEqual(['studio', null]);
    expect([localStorage.getItem('hub_look_v1'), localStorage.getItem('hub_hl_v1')]).toEqual(['aurora', 'mint']);
  });
  it('a route with an anchor of its own: the field before the anchor counts, the anchor\'s text does not', () => {
    expect(paint('/auth/home#/billing?view=plans&hub-theme=default#plans')).toEqual(['studio', null]);
    expect(paint('/auth/home#/guide#connect?hub-theme=default')).toEqual(['aurora', 'mint']);
  });
  it.each(ONE_ANSWER)('the first paint reads %s as %s', (route, reset) => {
    expect(paint(`/auth/home${route}`)).toEqual(reset ? ['studio', null] : ['aurora', 'mint']);
  });
});

describe('reset: a sign-in round trip keeps the reset', () => {
  const gateRedirect = (address: string): string => {
    history.replaceState(null, '', address);
    const real = window.location;
    const replace = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue(
      new Proxy(real, { get: (t, k) => (k === 'replace' ? replace : (Reflect.get(t, k) as unknown)) }) as Location,
    );
    new Function(gateSource as string)();
    vi.restoreAllMocks();
    return replace.mock.calls[0]?.[0] as string;
  };
  it('the boot gate (signed out, before the bundle) carries it to sign-in, from the query or the hash route', () => {
    expect(gateRedirect('/auth/hub/?view=keys&hub-theme=default#/keys')).toBe('/auth/login?view=keys&hub-theme=default');
    expect(gateRedirect('/auth/hub/#/keys?hub-theme=default')).toBe('/auth/login?view=keys&hub-theme=default');
    expect(gateRedirect('/auth/hub/#/keys')).toBe('/auth/login?view=keys');
  });
  it('the boot gate on a route with an anchor of its own: the field before the anchor counts, the anchor\'s text does not', () => {
    expect(gateRedirect('/auth/hub/#/keys?tab=all&hub-theme=default#plans')).toBe('/auth/login?view=keys&hub-theme=default');
    expect(gateRedirect('/auth/hub/#/keys#connect?hub-theme=default')).toBe('/auth/login?view=keys');
  });
  it.each(ONE_ANSWER)('the boot gate reads %s as %s', (route, reset) => {
    expect(gateRedirect(`/auth/hub/${route}`).includes('hub-theme=default')).toBe(reset);
  });
  it('keepHubState carries the in-memory flag (the address no longer has the field)', () => {
    history.replaceState(null, '', '/auth/home?hub=v3#/keys');
    expect(keepHubState('/auth/login')).not.toContain('hub-theme');
    __resetLoadSeams.set(true);
    expect(new URL(keepHubState('/auth/login'), location.origin).searchParams.get('hub-theme')).toBe('default');
  });
  it('the OAuth return allowlist (shared.js safeFinalPath) and its state query accept it, last, and nothing else', () => {
    const { safeFinalPath, hubStateQuery } = new Function(`${sharedSource as string}\n;return { safeFinalPath, hubStateQuery };`)() as {
      safeFinalPath: (p: string) => string | null;
      hubStateQuery: (s: string) => string;
    };
    for (const ok of ['/auth/home?hub-theme=default', '/auth/home?hub=v3&hub-theme=default', '/auth/home?hub=v3&preview=1&view=keys&hub-theme=default', '/auth/home?view=keys&hub-theme=default'])
      expect(safeFinalPath(ok), ok).toBe(ok);
    for (const bad of ['/auth/home?hub-theme=default&hub=v3', '/auth/home?hub-theme=dark', '/auth/home?hub=v3&hub-theme=default&x=1', '/auth/home?hub-theme=default&hub-theme=default'])
      expect(safeFinalPath(bad), bad).toBeNull();
    expect(hubStateQuery('?view=keys&hub-theme=default&lang=fr')).toBe('?view=keys&hub-theme=default');
    expect(hubStateQuery('?hub-theme=x')).toBe('');
  });
});

// ---- the boundaries ----
function Boom(): ReactElement {
  throw new Error('boom');
}
const titled = (name: string) =>
  function Page(): ReactElement {
    return (
      <h1 data-hub-title tabIndex={-1}>
        {name}
      </h1>
    );
  };
const page = (id: string, name: string): PageManifest =>
  definePage({ id, path: `/${id}`, title: 'title', layout: 'settings', load: async () => ({ default: titled(name) }), status: 'ready', sensitive: false, strings: { title: name } });

async function shellWith(props: { shell?: Parameters<typeof AppShell>[0]['shell']; onShellFail?: (stage: 'themed' | 'full', e: unknown) => void }, width = 1440) {
  installShared(loadShared()); // a signed-in tab: the shell reads whose Hub it is
  signIn();
  setViewport(width);
  const router = buildPageRouter([page('home', 'Home')], { queryClient: new QueryClient(), history: createMemoryHistory({ initialEntries: ['/home'] }) }, (pages, routed) => (
    <AppShell pages={pages} dock={null} {...props}>
      {routed}
    </AppShell>
  ));
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
  await screen.findByRole('heading', { level: 1, name: 'Home' });
}

describe('reset: the shell boundaries', () => {
  it('a themed shell that throws draws FULL\'s shell (a fresh controller), the page in it', async () => {
    const fail = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // A shell whose desktop tier is missing: the controller's grid read throws in the themed shell.
    await shellWith({ shell: { edges: {}, tiers: {}, states: {} }, onShellFail: fail });
    expect(fail).toHaveBeenCalledTimes(1);
    expect(fail.mock.calls[0]![0]).toBe('themed');
    const shell = document.querySelector<HTMLElement>('[data-hub-shell]')!;
    expect(shell).not.toBeNull();
    expect(shell.style.gridTemplateAreas).toBe('"notice notice notice" "side top top" "side line line" "side main dock"');
    expect(document.querySelector('[data-hub-bare]')).toBeNull();
  });
  it('a minimal themed shell (the built-in "simple" read through the v3 reader) draws as it says, no fallback', async () => {
    const fail = vi.fn();
    await shellWith({ shell: simpleShell(), onShellFail: fail }, 1024);
    expect(fail).not.toHaveBeenCalled();
    // simpleShell: Full's grid with the sidebar open on tablets too (railDefault expanded)
    expect(document.querySelector<HTMLElement>('[data-hub-shell]')!.style.gridTemplateColumns).toBe('var(--sidebar-w, 242px) minmax(0, 1fr) 0');
    expect(fullDocument()).toBeTruthy();
  });
  it('FULL\'s shell that throws too: the bare page, the page and the Reset button only', () => {
    const fail = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<ShellBoundaries themed={() => <Boom />} full={() => <Boom />} page={<h1>Page</h1>} onFail={fail} />);
    // Both stages failed (React reports the catches child first, in one commit).
    expect(fail.mock.calls.map((c) => c[0]).sort()).toEqual(['full', 'themed']);
    expect(document.querySelector('[data-hub-bare]')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Page' })).toBeInTheDocument();
    const reset = screen.getByRole('link', { name: strings['reset.defaultHub'] });
    expect(new URL(reset.getAttribute('href')!, location.origin).searchParams.get('hub-theme')).toBe('default');
    expect(document.querySelector('[data-hub-shell]')).toBeNull();
  });
  it('a factory that throws while BUILDING its shell (reading FULL, resolving) falls back as a throw while drawing', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fail = vi.fn();
    const throws = (): ReactElement => {
      throw new Error('resolve');
    };
    render(<ShellBoundaries themed={throws} full={throws} page={<h1>Page</h1>} onFail={fail} />);
    expect(fail.mock.calls.map((c) => c[0]).sort()).toEqual(['full', 'themed']);
    expect(document.querySelector('[data-hub-bare]')).not.toBeNull();
    expect(screen.getByRole('link', { name: strings['reset.defaultHub'] })).toBeInTheDocument();
  });
  it('a reset load draws FULL even when the caller gives a shell (only a preview draws over it)', async () => {
    __resetLoadSeams.set(true);
    try {
      await shellWith({ shell: simpleShell() }, 1024);
      // FULL folds to the rail on a tablet; simpleShell would keep the sidebar open
      expect(document.querySelector<HTMLElement>('[data-hub-shell]')!.style.gridTemplateColumns).toBe('var(--sidebar-w-collapsed) minmax(0, 1fr) 0');
    } finally {
      __resetLoadSeams.set(false);
    }
  });
  it('no themed shell: FULL throwing goes straight to the bare page', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fail = vi.fn();
    render(<ShellBoundaries themed={null} full={() => <Boom />} page={<h1>Page</h1>} onFail={fail} />);
    expect(fail.mock.calls.map((c) => c[0])).toEqual(['full']);
    expect(screen.getByRole('link', { name: strings['reset.defaultHub'] })).toBeInTheDocument();
  });
  it('the bare page keeps the Reset button when the page itself throws', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <BarePage>
        <Boom />
      </BarePage>,
    );
    expect(screen.getByRole('link', { name: strings['reset.defaultHub'] })).toBeInTheDocument();
  });
  it('the Reset part stands alone: no shell, no theme input, a link to the reset load', () => {
    history.replaceState(null, '', '/auth/home?hub=v3#/keys');
    render(<ResetPart />);
    expect(screen.getByRole('link', { name: strings['reset.defaultHub'] })).toHaveAttribute('href', `${location.origin}/auth/home?hub=v3&hub-theme=default#/keys`);
  });
  it('a Composed page whose arrangement throws draws FULL\'s arrangement for that page', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fail = vi.fn();
    render(
      <ComposedBoundary full={() => <p>Full arrangement</p>} onFail={fail}>
        <Boom />
      </ComposedBoundary>,
    );
    expect(screen.getByText('Full arrangement')).toBeInTheDocument();
    expect(fail).toHaveBeenCalledTimes(1);
  });
});
