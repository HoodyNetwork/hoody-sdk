// The frame in the shell (frame.ts through the controller): the Hub's own menu sets its strip's 80 px on the root and
// nothing else, and draws 386 px wide; a theme's layout tokens draw its sidebar width (unless the person dragged one), its rail width and its top bar
// height (not on a phone), and go again with the theme; a preview's tokens draw and end with it; Enter on the edge
// handle goes back to the theme's width.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { previewTheme } from '@core/themeApply';
import '../app/fixtures'; // the shell reads the sample data
import { definePage, type PageManifest } from '@kit/page';
import { buildSimple, FULL_TOKENS } from '@kit/theme/v3/documents';
import { canonicalText, readReadyMade, type Normalized } from '@kit/theme/v3/read';
import { buildPageRouter } from '../app/pageRouter';
import { AppShell } from './AppShell';
import { frameOf, type FrameTokens } from './frame';
import { shellOf, tokensOf } from './grid/shellGrid';
import { __resetLoadSeams } from './resetLoad';
import { installThemeApply } from './themePreview';

vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

/** Simple with these layout tokens over FULL's. */
function docWith(tokens: Record<string, number>): Normalized {
  const d = buildSimple() as unknown as { layout: { tokens: unknown } };
  d.layout.tokens = { ...(FULL_TOKENS as Record<string, number>), ...tokens };
  const r = readReadyMade(canonicalText(d as never));
  if (!r.ok) throw new Error(`refused: ${r.code} at ${r.path}`);
  return r.value;
}

/** Whether a width query holds at `w`: (width < N), (width >= N), (min-width: N) or (max-width: N). */
function holds(q: string, w: number): boolean {
  const range = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
  if (range) return range[1] === '<' ? w < Number(range[2]) : w >= Number(range[2]);
  const limit = /\((min|max)-width:\s*(\d+)px\)/.exec(q);
  return !!limit && (limit[1] === 'min' ? w >= Number(limit[2]) : w <= Number(limit[2]));
}
function setViewport(w: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: holds(q, w),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  }));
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

/** The shell on Home, or on Account: the Hub's own menu has a list to size there, and only its strip beside Home. */
async function shellAt(width: number, themed?: { doc: Normalized }, at: 'home' | 'account' = 'home') {
  setViewport(width);
  const history = createMemoryHistory({ initialEntries: [`/${at}`] });
  const shell = themed ? shellOf(themed.doc) : undefined;
  const frame: FrameTokens | undefined = themed ? frameOf(tokensOf(themed.doc)) : undefined;
  const router = buildPageRouter([page('home', 'Home'), page('account', 'Account')], { queryClient: new QueryClient(), history }, (pages, routed) => (
    <AppShell pages={pages} dock={null} shell={shell} frame={frame}>
      {routed}
    </AppShell>
  ));
  const view = await act(async () => {
    const v = render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
    return v;
  });
  await screen.findByRole('heading', { level: 1, name: at === 'home' ? 'Home' : 'Account' });
  return view;
}
const shellEl = () => document.querySelector<HTMLElement>('[data-hub-shell]')!;
const rootProp = (n: string) => document.documentElement.style.getPropertyValue(n);
const FRAME_PROPS = ['--sidebar-w', '--sidebar-w-collapsed', '--topbar-h', '--rail-w', '--content-max', '--content-max-centered'];
const rootFrame = () => FRAME_PROPS.filter((n) => rootProp(n) !== '');
const handle = () => screen.getByRole('separator');

const offs: Array<() => void> = [];
beforeEach(() => {
  __resetLoadSeams.set(false);
  localStorage.clear();
});
afterEach(() => {
  while (offs.length) offs.pop()!();
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  __resetLoadSeams.set(false);
});

describe('FULL\'s frame', () => {
  it('sets only the strip\'s 96 px on the root and draws the 386 px menu; the handle runs from the strip to 516', async () => {
    localStorage.setItem('hub.v3.shell', JSON.stringify({ collapsed: false }));
    await shellAt(1440, undefined, 'account');
    expect(rootFrame()).toEqual(['--sidebar-w-collapsed']);
    expect(rootProp('--sidebar-w-collapsed')).toBe('96px');
    expect(shellEl().style.getPropertyValue('--sidebar-w')).toBe('386px');
    expect(handle().getAttribute('aria-valuemin')).toBe('96');
    expect(handle().getAttribute('aria-valuemax')).toBe('516');
  });
});

describe('a theme\'s layout tokens', () => {
  const doc = () => docWith({ 'sidebar-w': 300, 'sidebar-w-collapsed': 64, 'topbar-h': 64, 'content-max': 1200 });

  it('draw the theme\'s sidebar width when the person has none, its rail width and top bar height on the root; gone with the shell', async () => {
    localStorage.setItem('hub.v3.shell', JSON.stringify({ collapsed: false }));
    const view = await shellAt(1440, { doc: doc() });
    expect(shellEl().style.getPropertyValue('--sidebar-w')).toBe('300px');
    expect(rootProp('--sidebar-w-collapsed')).toBe('64px');
    expect(rootProp('--topbar-h')).toBe('64px');
    expect(rootProp('--content-max')).toBe('1200px');
    expect(rootProp('--sidebar-w')).toBe('');
    expect(handle().getAttribute('aria-valuemin')).toBe('64');
    view.unmount();
    expect(rootFrame()).toEqual([]);
  });

  it('the person\'s dragged width beats the theme\'s; a stored width outside the range is no width of their own', async () => {
    localStorage.setItem('hub.v3.shell', JSON.stringify({ collapsed: false }));
    localStorage.setItem('hub.v3.pane.sidebar.w', '260');
    const view = await shellAt(1440, { doc: doc() });
    expect(shellEl().style.getPropertyValue('--sidebar-w')).toBe('260px');
    view.unmount();
    localStorage.setItem('hub.v3.pane.sidebar.w', '900');
    await shellAt(1440, { doc: doc() });
    expect(shellEl().style.getPropertyValue('--sidebar-w')).toBe('300px');
  });

  it('Enter on the edge handle goes back to the theme\'s width (and makes it the person\'s own)', async () => {
    localStorage.setItem('hub.v3.shell', JSON.stringify({ collapsed: false }));
    localStorage.setItem('hub.v3.pane.sidebar.w', '260');
    await shellAt(1440, { doc: doc() });
    act(() => {
      fireEvent.keyDown(handle(), { key: 'Enter' });
    });
    expect(shellEl().style.getPropertyValue('--sidebar-w')).toBe('300px');
    expect(localStorage.getItem('hub.v3.pane.sidebar.w')).toBe('300');
  });

  it('on a phone the top bar keeps its own height (no --topbar-h on the root); the rest still applies', async () => {
    await shellAt(390, { doc: doc() });
    expect(rootProp('--topbar-h')).toBe('');
    expect(rootProp('--sidebar-w-collapsed')).toBe('64px');
  });
});

describe('a preview\'s frame', () => {
  it('draws with the preview and goes with its end, the shell staying mounted; FULL\'s draws again', async () => {
    offs.push(installThemeApply());
    localStorage.setItem('hub.v3.shell', JSON.stringify({ collapsed: false }));
    await shellAt(1440, undefined, 'account');
    const heading = screen.getByRole('heading', { level: 1, name: 'Account' });
    let h!: ReturnType<typeof previewTheme>;
    act(() => {
      h = previewTheme(docWith({ 'sidebar-w': 320, 'topbar-h': 60 }), {});
    });
    expect(shellEl().style.getPropertyValue('--sidebar-w')).toBe('320px');
    expect(rootProp('--topbar-h')).toBe('60px');
    act(() => h.end());
    expect(shellEl().style.getPropertyValue('--sidebar-w')).toBe('386px');
    expect(rootFrame()).toEqual(['--sidebar-w-collapsed']);
    expect(rootProp('--sidebar-w-collapsed')).toBe('96px');
    expect(screen.getByRole('heading', { level: 1, name: 'Account' })).toBe(heading);
    for (const pane of ['sidebar', 'sidebar-areas']) expect(localStorage.getItem(`hub.v3.pane.${pane}.w`), pane).toBeNull();
  });
});
