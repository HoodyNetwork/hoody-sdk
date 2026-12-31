// The nav's drawing modes per tier through the shell (controller + regions), the theme's nav reaching the sidebar, and
// the rail's More tools panel.
// - "list": today's sidebar; "rail": always the rail, no fold toggle, no width handle; "none": no nav and a 0 track;
//   "tabs" at an inline tier: no sidebar. FULL is "list" everywhere; beside Home, which has no list, its strip alone.
// - The rail panel: the More tools button's next sibling, not a dialog, an open overlay; closes on Escape (default
//   prevented, focus back on the button), a press outside, focus leaving and the groups scrolling; the button toggles.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../app/fixtures'; // the shell reads the sample data
import { definePage, type PageManifest } from '@kit/page';
import { buildSimple, FULL_SHELL } from '@kit/theme/v3/documents';
import { canonicalText, readReadyMade, type Normalized } from '@kit/theme/v3/read';
import { buildPageRouter } from '../app/pageRouter';
import { AppShell } from './AppShell';
import { ShellDataProvider } from './context';
import { shellOf } from './grid/shellGrid';
import { shellNavOf, type ShellNav } from './navDoc';
import { PagesProvider } from './pageLinks';
import { __resetLoadSeams } from './resetLoad';
import { Sidebar } from './Sidebar';

vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

/** Simple with the desktop tier's nav mode set. */
function docWithNav(mode: string): Normalized {
  const d = buildSimple() as unknown as { layout: { shell: unknown } };
  const shell = JSON.parse(JSON.stringify(FULL_SHELL)) as { tiers: Record<string, { nav: string }> };
  shell.tiers.desktop!.nav = mode;
  d.layout.shell = shell;
  const r = readReadyMade(canonicalText(d as never));
  if (!r.ok) throw new Error(`refused: ${r.code} at ${r.path}`);
  return r.value;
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
const titled = (name: string) =>
  function Page(): ReactElement {
    return (
      <h1 data-hub-title tabIndex={-1}>
        {name}
      </h1>
    );
  };
const page = (id: string, name: string, group = 'main', order = 0): PageManifest =>
  definePage({ id, path: `/${id}`, title: 'title', layout: 'settings', load: async () => ({ default: titled(name) }), status: 'ready', sensitive: false, strings: { title: name }, nav: { group, order, icon: 'apps', label: 'title' } } as never);

async function shellAt(width: number, doc?: Normalized, at = { path: '/home', name: 'Home' }) {
  setViewport(width);
  const history = createMemoryHistory({ initialEntries: [at.path] });
  const pages = [page('home', 'Home'), page('mail', 'Email'), page('programs', 'Programs', 'build', 10)];
  const router = buildPageRouter(pages, { queryClient: new QueryClient(), history }, (ps, routed) => (
    <AppShell pages={ps} dock={null} shell={doc ? shellOf(doc) : undefined} nav={doc ? shellNavOf(doc) : undefined}>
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
  await screen.findByRole('heading', { level: 1, name: at.name });
}
const shellEl = () => document.querySelector<HTMLElement>('[data-hub-shell]')!;
const sidebar = () => document.querySelector<HTMLElement>('[data-hub-sidebar]');

beforeEach(() => {
  __resetLoadSeams.set(false);
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('nav modes', () => {
  it('FULL: the list, with its fold toggle and width handle', async () => {
    localStorage.setItem('hub.v3.shell', JSON.stringify({ collapsed: false }));
    // On a page whose area has a list: beside Home only the strip stands, and nothing folds.
    await shellAt(1440, undefined, { path: '/programs', name: 'Programs' });
    expect(sidebar()).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument();
    expect(screen.getByRole('separator', { name: 'Sidebar width' })).toBeInTheDocument();
  });
  it('"rail": the rail whatever the person chose, no fold toggle, no handle', async () => {
    localStorage.setItem('hub.v3.shell', JSON.stringify({ collapsed: false }));
    await shellAt(1440, docWithNav('rail'));
    expect(shellEl().style.gridTemplateColumns.startsWith('var(--sidebar-w-collapsed)')).toBe(true);
    expect(screen.queryByRole('button', { name: /Expand sidebar|Collapse sidebar/ })).toBeNull();
    expect(screen.queryByRole('separator')).toBeNull();
  });
  it('"none" and "tabs" at an inline tier: no sidebar, its track 0', async () => {
    await shellAt(1440, docWithNav('none'));
    expect(sidebar()).toBeNull();
    expect(shellEl().style.gridTemplateColumns.startsWith('0 ')).toBe(true);
    cleanup();
    await shellAt(1440, docWithNav('tabs'));
    expect(sidebar()).toBeNull();
  });
  it('the theme\'s nav reaches the sidebar: Simple lists its own and the rest is in More tools', async () => {
    localStorage.setItem('hub.v3.shell', JSON.stringify({ collapsed: false }));
    await shellAt(1440, docWithNav('list'));
    expect(screen.getByRole('button', { name: 'More tools' })).toHaveAttribute('aria-expanded', 'false');
  });
});

const PAGES = [
  { id: 'home', path: '/home', title: 'Home', strings: { Home: 'Home' }, status: 'ready', nav: { group: 'main', order: 0, icon: 'apps', label: 'Home' } },
  { id: 'programs', path: '/programs', title: 'Programs', strings: { Programs: 'Programs' }, status: 'ready', nav: { group: 'build', order: 10, icon: 'apps', label: 'Programs' } },
  { id: 'logs', path: '/logs', title: 'Logs', strings: { Logs: 'Logs' }, status: 'ready', nav: { group: 'build', order: 40, icon: 'apps', label: 'Logs' } },
] as unknown as PageManifest[];
const NAV: ShellNav = { groups: [{ label: 'default', entries: [{ id: 'home', label: 'default', icon: 'default' }] }], more: 'drawer', drawerCols: 1, tabs: [], marks: { bots: 'row', counts: 'number' } };

async function rail(at = '/home') {
  const Component = () => (
    <PagesProvider pages={PAGES}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [] }}>
        <Sidebar pages={PAGES} nav={NAV} collapsed onToggleCollapsed={() => {}} onNavigate={() => {}} />
      </ShellDataProvider>
      <button type="button">outside</button>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: [at] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}
const more = () => screen.getByRole('button', { name: 'More tools' });
const panel = () => document.querySelector<HTMLElement>('[data-hub-overlay="nav-more"]');

describe('the rail\'s More tools panel', () => {
  it('opens as the button\'s next sibling, not a dialog, with the rows and their words; the button toggles it', async () => {
    await rail();
    expect(panel()).toBeNull();
    expect(screen.queryByRole('link', { name: 'Programs' })).toBeNull();
    fireEvent.click(more());
    expect(more()).toHaveAttribute('aria-expanded', 'true');
    const p = panel()!;
    expect(p.previousElementSibling?.contains(more()) || p.previousElementSibling === more()).toBe(true);
    expect(p).not.toHaveAttribute('role');
    expect(more()).toHaveAttribute('aria-controls', p.id);
    expect([...p.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Programs', 'Logs']);
    // Rows of the panel are not rows of the rail.
    expect(Number(sidebar()!.style.getPropertyValue('--nav-rows'))).toBe(1);
    fireEvent.click(more());
    expect(panel()).toBeNull();
  });
  it('Escape closes it with the default prevented and focus back on the button', async () => {
    await rail();
    fireEvent.click(more());
    screen.getByRole('link', { name: 'Programs' }).focus();
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    act(() => {
      document.activeElement!.dispatchEvent(esc);
    });
    expect(esc.defaultPrevented).toBe(true);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(more());
  });
  it('a press outside, focus leaving or the groups scrolling closes it', async () => {
    await rail();
    fireEvent.click(more());
    fireEvent.pointerDown(screen.getByRole('button', { name: 'outside' }));
    expect(panel()).toBeNull();
    fireEvent.click(more());
    act(() => screen.getByRole('button', { name: 'outside' }).focus());
    expect(panel()).toBeNull();
    fireEvent.click(more());
    // The groups: the scroll box holding the More tools group.
    fireEvent.scroll(panel()!.closest('[role="group"]')!.parentElement!);
    expect(panel()).toBeNull();
  });
  it('the button shows the current page is behind it', async () => {
    await rail('/logs');
    expect(more().className).toMatch(/current/);
  });
});
