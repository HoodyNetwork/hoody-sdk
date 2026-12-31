// The Ask dock in the real AppShell: opening it by any entry puts focus in the
// dock (the composer, as Ctrl/⌘J does) and closing puts focus back on what opened it, else on the page, never on
// <body>. On a phone the dock is a full-screen sheet, opened by the first row of the search: a reload never brings it
// back open, Esc closes it, and the chrome under it is inert. From 768 to 1279 the dock overlays the page and always
// leaves a strip of the page; it folds the menu to its strip, and beside a menu opened again it is drawn narrower.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { Activity, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAskDock } from '@kit/ask';
import { Dialog } from '@kit/overlays/Dialog';
import { showToast } from '@kit/states/Toast';
import barStrings from './bar/strings.en.json';
import { restoreChrome, useChromeHidden } from './chrome';
import { useShellPrefs } from './prefs';
import strings from './strings.en.json';
import { definePage, type PageManifest } from '@kit/page';
import '../app/fixtures'; // the shell reads the sample data
import { buildRouter } from '../app/router';

// A stand-in Ask conversation: a composer and the panel's own Close, as the Ask panel draws them.
// `panel.composer` false: a panel with no composer yet (no account, no computer), only its Close.
const panel = vi.hoisted(() => ({ composer: true }));
vi.mock('../ask', async () => {
  const { useAskDock: dock } = await import('@kit/ask');
  let composer: HTMLTextAreaElement | null = null;
  function AskPanel() {
    const ask = dock();
    return (
      <div>
        {panel.composer && <textarea aria-label="Message to your agent" ref={(e) => { composer = e; }} />}
        <button type="button" onClick={ask.close}>Close Agent</button>
      </div>
    );
  }
  return {
    AskPanel,
    focusAsk: () => {
      if (!composer?.isConnected) return false;
      composer.focus();
      return true;
    },
    askHasFocus: () => !!composer && composer === document.activeElement,
    useAskWaiting: () => false,
    useOpenGates: () => new Set<string>(),
    useAskActivityLabel: () => ({ activity: null, label: '' }),
  };
});

// The viewport: matchMedia answers the shell's width queries against `vw`, as a browser of that width would, and
// resizeViewport tells every listener, as a window resize does.
let vw = 1024;
const mediaListeners = new Set<() => void>();
function setViewport(w: number) {
  vw = w;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
  vi.stubGlobal('matchMedia', (q: string) => {
    const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q), min = /\(min-width:\s*(\d+)px\)/.exec(q), max = /\(max-width:\s*(\d+)px\)/.exec(q);
    const matches = m ? (m[1] === '<' ? vw < Number(m[2]) : vw >= Number(m[2])) : min ? vw >= Number(min[1]) : max ? vw <= Number(max[1]) : false;
    return {
      matches,
      media: q,
      addEventListener: (_: string, l: () => void) => mediaListeners.add(l),
      removeEventListener: (_: string, l: () => void) => mediaListeners.delete(l),
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    };
  });
}
async function resizeViewport(w: number) {
  setViewport(w);
  await act(async () => {
    for (const l of [...mediaListeners]) l();
    window.dispatchEvent(new Event('resize'));
  });
  await act(async () => {
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  });
}
const frame = () => act(async () => { await new Promise((r) => requestAnimationFrame(() => r(null))); });

function Home() {
  return (
    <h1 data-hub-title tabIndex={-1}>
      Home
    </h1>
  );
}
const page = (id: string, component: () => ReactElement): PageManifest =>
  definePage({ id, path: `/${id}`, title: 'title', layout: 'settings', load: async () => ({ default: component }), status: 'ready', sensitive: false, strings: { title: 'Home' } });
/** A page with a list in the left menu (Account & help); beside Home only the menu's strip stands. */
const LISTED: PageManifest = { ...page('support', Home), nav: { group: 'help', order: 0, icon: 'apps', label: 'title' } };

async function shell(shown: PageManifest = page('home', Home)) {
  const router = buildRouter([shown], { queryClient: new QueryClient(), history: createMemoryHistory({ initialEntries: [shown.path] }) });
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

const topAsk = () => screen.getAllByRole('button', { name: 'AI' }).find((b) => b.closest('header')) as HTMLElement;
const dock = () => document.querySelector<HTMLElement>('[data-hub-dock]');
const composer = () => screen.getByRole('textbox', { name: 'Message to your agent' });
/** The phone bar's button of the search. */
const topSearch = () => screen.getAllByRole('button', { name: (n) => n.startsWith(barStrings['field.search']) }).find((b) => b.closest('header')) as HTMLElement;
/** Opens the dock the way its width offers: the bar's AI button, or on a phone the first row of the search. */
async function openAsk() {
  if (vw >= 768) {
    fireEvent.click(topAsk());
    return;
  }
  // A browser gives an inert element no focus; the test DOM does, and the closing search would put it on the bar under the sheet.
  if (!vi.isMockFunction(HTMLElement.prototype.focus)) {
    const focus = HTMLElement.prototype.focus;
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement, options?: FocusOptions) {
      if (!this.closest('[inert]')) focus.call(this, options);
    });
  }
  fireEvent.click(topSearch());
  // The search's code is loaded as it first opens.
  await screen.findAllByRole('menuitem', undefined, { timeout: 20_000 });
  const first = () => screen.getAllByRole('menuitem')[0] as HTMLElement;
  // The test DOM does not run the field's autoFocus on a portal mount: put the caret there as the open does.
  act(() => within(first().closest('[role="dialog"]') as HTMLElement).getByRole('searchbox').focus());
  expect(first().textContent?.startsWith(barStrings['find.start.ask'])).toBe(true);
  fireEvent.click(first());
}

beforeEach(() => {
  setViewport(1024);
  panel.composer = true;
});
afterEach(() => {
  cleanup();
  const { result } = renderHook(() => useAskDock());
  act(() => {
    result.current.close();
    result.current.setWidth(undefined);
  });
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  mediaListeners.clear();
  localStorage.clear();
});

describe('Ask dock focus', () => {
  it('the top bar Ask button opens the dock with focus in its composer; Close puts focus back on the button', async () => {
    await shell();
    topAsk().focus();
    fireEvent.click(topAsk());
    await waitFor(() => expect(document.activeElement).toBe(composer()));
    fireEvent.click(screen.getByRole('button', { name: 'Close Agent' }));
    expect(dock()).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(topAsk()));
  });

  it('opened with Ctrl J from the page: closing returns to the page title, never to <body>', async () => {
    await shell();
    const h1 = screen.getByRole('heading', { level: 1, name: 'Home' });
    h1.focus();
    fireEvent.keyDown(window, { key: 'j', ctrlKey: true });
    await waitFor(() => expect(document.activeElement).toBe(composer()));
    fireEvent.click(screen.getByRole('button', { name: 'Close Agent' }));
    await waitFor(() => expect(document.activeElement).toBe(h1));
  });

  it('a panel with no composer yet: focus goes to its first control, never the hidden grip or <body>', async () => {
    for (const w of [390, 1024]) {
      setViewport(w);
      panel.composer = false;
      await shell();
      await openAsk();
      await waitFor(() => expect(document.activeElement, `width ${w}`).toBe(screen.getByRole('button', { name: 'Close Agent' })));
      fireEvent.click(screen.getByRole('button', { name: 'Close Agent' }));
      cleanup();
    }
  });

  it('closed while focus is on the page already: focus stays where it is', async () => {
    await shell();
    fireEvent.click(topAsk());
    await waitFor(() => expect(document.activeElement).toBe(composer()));
    const h1 = screen.getByRole('heading', { level: 1, name: 'Home' });
    h1.focus();
    const { result } = renderHook(() => useAskDock());
    act(() => result.current.close());
    await act(async () => { await new Promise((r) => requestAnimationFrame(() => r(null))); });
    expect(document.activeElement).toBe(h1);
  });
});

describe('Ask on a phone (a full-screen sheet)', () => {
  it('Esc closes the sheet; the row that opened it is gone with the search, so focus goes to the page title, never <body>', async () => {
    setViewport(390);
    await shell();
    topSearch().focus();
    await openAsk();
    await waitFor(() => expect(document.activeElement).toBe(composer()));
    fireEvent.keyDown(composer(), { key: 'Escape' });
    expect(dock()).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Home' })));
  });

  it('Esc closes the sheet even when a tap on blank sheet left focus on <body>; Ctrl J closes it too', async () => {
    setViewport(390);
    await shell();
    await openAsk();
    await waitFor(() => expect(document.activeElement).toBe(composer()));
    // Esc that ends an IME composition is the composition's.
    fireEvent.keyDown(composer(), { key: 'Escape', isComposing: true });
    expect(dock()).not.toBeNull();
    // A dialog over the sheet keeps its Esc, even one that does not close on it.
    const over = document.createElement('div');
    over.setAttribute('role', 'dialog');
    document.body.append(over);
    fireEvent.keyDown(over, { key: 'Escape' });
    expect(dock()).not.toBeNull();
    over.remove();
    (document.activeElement as HTMLElement).blur();
    expect(document.activeElement).toBe(document.body);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(dock()).toBeNull();
    await openAsk();
    await waitFor(() => expect(document.activeElement).toBe(composer()));
    fireEvent.keyDown(window, { key: 'j', ctrlKey: true });
    expect(dock()).toBeNull();
  });

  it('while the sheet is open the chrome under it is inert and page keys are held; closed, both lift', async () => {
    setViewport(390);
    await shell();
    const main = document.getElementById('hub-main') as HTMLElement;
    const bar = topSearch().closest('header') as HTMLElement;
    await openAsk();
    await waitFor(() => expect(dock()).not.toBeNull());
    expect(main.inert).toBe(true);
    expect(bar.inert).toBe(true);
    expect((screen.getByText(/skip to/i) as HTMLElement).inert).toBe(true);
    expect(document.querySelector('[data-hub-overlay]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close Agent' }));
    expect(main.inert).toBe(false);
    expect(bar.inert).toBe(false);
    expect(document.querySelector('[data-hub-overlay]')).toBeNull();
  });

  it('wider than a phone the dock is a region: Esc returns focus to the page and the dock stays open', async () => {
    await shell();
    fireEvent.click(topAsk());
    await waitFor(() => expect(document.activeElement).toBe(composer()));
    fireEvent.keyDown(composer(), { key: 'Escape' });
    expect(dock()).not.toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Home' }));
    expect((document.getElementById('hub-main') as HTMLElement).inert).toBe(false);
  });
});

describe('Ask dock width', () => {
  const grip = () => screen.getByRole('separator', { name: /resize/i });

  it('768-1279 (overlay): a wide remembered width is drawn narrower so the page keeps a strip; the grip says so', async () => {
    setViewport(768);
    const { result } = renderHook(() => useAskDock());
    act(() => result.current.setWidth(560));
    await shell();
    fireEvent.click(topAsk());
    await waitFor(() => expect(dock()).not.toBeNull());
    // 768 - 96 (rail) - 288 (page strip) = 384.
    expect(dock()?.style.getPropertyValue('--dock-cur')).toBe('384px');
    expect(grip().getAttribute('aria-valuenow')).toBe('384');
    expect(grip().getAttribute('aria-valuemax')).toBe('384');
    fireEvent.keyDown(grip(), { key: 'ArrowLeft' });
    expect(grip().getAttribute('aria-valuenow')).toBe('384');
  });

  it('>= 1280 (push): the remembered width is drawn as is', async () => {
    setViewport(1440);
    const { result } = renderHook(() => useAskDock());
    act(() => result.current.setWidth(560));
    await shell();
    fireEvent.click(topAsk());
    await waitFor(() => expect(dock()).not.toBeNull());
    expect(dock()?.style.getPropertyValue('--dock-cur')).toBe('560px');
    expect(grip().getAttribute('aria-valuemax')).toBe('560');
  });

  it('768-1279 with the menu open: the dock folds it to its strip; opened again, the page strip is kept beside the full menu and the asked width is kept for wider', async () => {
    setViewport(1024);
    const { result } = renderHook(() => useShellPrefs());
    act(() => result.current.setCollapsed(false));
    const dockHook = renderHook(() => useAskDock());
    act(() => dockHook.result.current.setWidth(560));
    await shell(LISTED);
    fireEvent.click(topAsk());
    await waitFor(() => expect(dock()).not.toBeNull());
    // Folded: 1024 - 96 (strip) - 288 (page strip) leaves more than the 560 asked for.
    expect(dock()?.style.getPropertyValue('--dock-cur')).toBe('560px');
    fireEvent.click(screen.getByRole('button', { name: strings['nav.expand'] }));
    // 1024 - 386 (menu) - 288 (page strip) = 350.
    expect(dock()?.style.getPropertyValue('--dock-cur')).toBe('350px');
    expect(grip().getAttribute('aria-valuemax')).toBe('350');
    // A move starts from the drawn width; what is remembered is what was asked (wider shows it), drawn within the cap.
    fireEvent.keyDown(grip(), { key: 'ArrowLeft' });
    expect(dockHook.result.current.width).toBe(366);
    expect(grip().getAttribute('aria-valuenow')).toBe('350');
    fireEvent.keyDown(grip(), { key: 'ArrowRight' });
    expect(dockHook.result.current.width).toBe(334);
    expect(grip().getAttribute('aria-valuenow')).toBe('334');
    act(() => result.current.setCollapsed(true));
  });
});

describe('the Ask dock as a sheet: focus, composition, Esc and width', () => {
  it('the open dock becoming the sheet (a resize below 768) takes focus from the page; wider again, the page is live', async () => {
    await shell();
    fireEvent.click(topAsk());
    await waitFor(() => expect(document.activeElement).toBe(composer()));
    const h1 = screen.getByRole('heading', { level: 1, name: 'Home' });
    h1.focus();
    await resizeViewport(390);
    const main = document.getElementById('hub-main') as HTMLElement;
    expect(main.inert).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(composer()));
    // Another resize while it is a sheet moves nothing: focus the person put on the panel's Close stays there.
    screen.getByRole('button', { name: 'Close Agent' }).focus();
    await resizeViewport(375);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close Agent' }));
    await resizeViewport(1024);
    expect(main.inert).toBe(false);
    expect(dock()).not.toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close Agent' }));
  });

  it('focus mode ending on a phone with the dock open brings focus into the sheet', async () => {
    setViewport(390);
    await shell();
    await openAsk();
    await waitFor(() => expect(document.activeElement).toBe(composer()));
    const hide = renderHook(() => useChromeHidden(true));
    await frame();
    expect((document.getElementById('hub-main') as HTMLElement).inert).toBe(false);
    const h1 = screen.getByRole('heading', { level: 1, name: 'Home' });
    h1.focus();
    act(() => restoreChrome());
    await waitFor(() => expect(document.activeElement).toBe(composer()));
    hide.unmount();
  });

  it('Ctrl J inside an IME composition is the composition\'s: the sheet stays and the key is not taken', async () => {
    setViewport(390);
    await shell();
    await openAsk();
    await waitFor(() => expect(document.activeElement).toBe(composer()));
    const notTaken = fireEvent.keyDown(composer(), { key: 'j', ctrlKey: true, isComposing: true });
    expect(notTaken).toBe(true);
    expect(dock()).not.toBeNull();
    const taken = !fireEvent.keyDown(composer(), { key: 'j', ctrlKey: true });
    expect(taken).toBe(true);
    expect(dock()).toBeNull();
  });

  it('a busy dialog over the sheet keeps Esc even when focus fell to <body>; with it gone, Esc closes', async () => {
    setViewport(390);
    await shell();
    await openAsk();
    await waitFor(() => expect(document.activeElement).toBe(composer()));
    const over = document.createElement('div');
    over.setAttribute('role', 'alertdialog');
    over.innerHTML = '<button type="button">Working</button>';
    document.body.append(over);
    (over.querySelector('button') as HTMLButtonElement).focus();
    (document.activeElement as HTMLElement).blur();
    expect(document.activeElement).toBe(document.body);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(dock()).not.toBeNull();
    over.remove();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(dock()).toBeNull();
  });

  it('at 768 with the menu opened again beside it the dock keeps the page strip, drawn below DOCK_MIN (192); the grip agrees', async () => {
    setViewport(768);
    const prefs = renderHook(() => useShellPrefs());
    act(() => prefs.result.current.setCollapsed(false));
    const dockHook = renderHook(() => useAskDock());
    act(() => dockHook.result.current.setWidth(400));
    await shell(LISTED);
    fireEvent.click(topAsk());
    await waitFor(() => expect(dock()).not.toBeNull());
    const grip = screen.getByRole('separator', { name: /resize/i });
    // Folded: 768 - 96 (strip) - 288 (page strip) = 384, a little less than the 400 asked for.
    expect(dock()?.style.getPropertyValue('--dock-cur')).toBe('384px');
    fireEvent.click(screen.getByRole('button', { name: strings['nav.expand'] }));
    // The menu is drawn 288 wide, which leaves 480; without the page strip of 288 that is 192.
    expect(dock()?.style.getPropertyValue('--dock-cur')).toBe('192px');
    expect(grip.getAttribute('aria-valuenow')).toBe('192');
    expect(grip.getAttribute('aria-valuemax')).toBe('192');
    expect(grip.getAttribute('aria-valuemin')).toBe('192');
    expect(dockHook.result.current.width).toBe(400);
    act(() => prefs.result.current.setCollapsed(true));
  });

  it('focus the person moves before the dock has drawn stays where they put it', async () => {
    await shell();
    const h1 = screen.getByRole('heading', { level: 1, name: 'Home' });
    topAsk().focus();
    fireEvent.click(topAsk());
    h1.focus();
    await frame();
    expect(document.activeElement).toBe(h1);
  });

  it('an opener that is gone by the close: focus goes to the page title, never <body>', async () => {
    await shell();
    const opener = document.createElement('button');
    opener.textContent = 'Ask about this';
    (document.getElementById('hub-main') as HTMLElement).append(opener);
    opener.focus();
    const { result } = renderHook(() => useAskDock());
    act(() => result.current.open());
    await waitFor(() => expect(document.activeElement).toBe(composer()));
    opener.remove();
    fireEvent.click(screen.getByRole('button', { name: 'Close Agent' }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Home' })));
  });

  it('a sticky toast is no dialog over the sheet: Esc still closes it', async () => {
    setViewport(390);
    await shell();
    await openAsk();
    await waitFor(() => expect(document.activeElement).toBe(composer()));
    act(() => {
      showToast({ title: 'That change may have gone through', tone: 'unknown', action: { label: 'Check', onAction: () => undefined } });
    });
    await screen.findByRole('alertdialog');
    composer().focus();
    fireEvent.keyDown(composer(), { key: 'Escape' });
    expect(dock()).toBeNull();
  });

  it('a dialog of a page kept hidden (an Activity) is no dialog over the sheet; shown, it keeps Esc', async () => {
    setViewport(390);
    await shell();
    await openAsk();
    await waitFor(() => expect(document.activeElement).toBe(composer()));
    const host = document.createElement('div');
    document.body.append(host);
    const kept = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <Dialog isOpen onOpenChange={() => {}} title="Kept page dialog" isDismissable={false} />
      </Activity>
    );
    const r = render(kept('visible'), { container: host });
    await screen.findByRole('dialog', { name: 'Kept page dialog' });
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(dock()).not.toBeNull();
    r.rerender(kept('hidden'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Kept page dialog' })).toBeNull());
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    composer().focus();
    fireEvent.keyDown(composer(), { key: 'Escape' });
    expect(dock()).toBeNull();
    r.unmount();
    host.remove();
  });
});

// Last in the file: it loads the modules anew, and code the shell loads after that (the search) would open another copy of the dock.
describe('Ask remembered over a load', () => {
  it('a dock remembered open is not reopened over the page on a phone; wider, it is', async () => {
    for (const [w, open] of [[390, false], [1024, true]] as const) {
      setViewport(w);
      localStorage.setItem('hub.v3.ask', JSON.stringify({ open: true }));
      vi.resetModules();
      const fresh = await import('@kit/ask');
      const { result, unmount } = renderHook(() => fresh.useAskDock());
      expect(result.current.isOpen, `width ${w}`).toBe(open);
      unmount();
    }
  });
});
