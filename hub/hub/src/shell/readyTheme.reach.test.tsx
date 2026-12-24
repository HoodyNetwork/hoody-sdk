// Simple hides nothing for good: every destination of Full's menu, taken from the pages this Hub really serves, is in
// Simple's menu or one press away in More tools, once each, in the open sidebar, on the rail and on a phone (tab bar
// plus drawer). Money, account and help stay outside More tools. The account menu keeps every row, Sign out included.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore, queryClient } from '@core';
import { projectReadyTheme } from '@core/hubReadyTheme';
import { definePage, type PageManifest } from '@kit/page';
import { buildPageRouter } from '../app/pageRouter';
import { discoverPages, visiblePages } from '../app/pages';
import { AppShell } from './AppShell';
import { BottomNav } from './BottomNav';
import { ShellDataProvider } from './context';
import { fullShellNav, type ShellNav } from './navDoc';
import { PagesProvider } from './pageLinks';
import { recordReadyThemes, simpleShellTheme } from './readyTheme';
import { __resetLoadSeams } from './resetLoad';
import { Sidebar } from './Sidebar';
import strings from './strings.en.json';

vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

/** The pages a person's Hub serves, without their count readers (nothing is fetched here). */
const PAGES: readonly PageManifest[] = visiblePages(discoverPages().pages, { preview: false, only: '', fixtures: false }).map((p) => ({ ...p, navCount: undefined }));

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

beforeEach(() => {
  __resetLoadSeams.set(false);
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

type Form = 'the open sidebar' | 'the rail' | 'a phone';
const FORMS: Form[] = ['the open sidebar', 'the rail', 'a phone'];
const hrefs = (root: ParentNode) => [...root.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')!);

/** The menu of `nav` in one form, on Home: what it links to at once, and with More tools open. */
async function menu(nav: ShellNav, form: Form): Promise<{ direct: string[]; all: string[] }> {
  setViewport(form === 'a phone' ? 390 : 1440);
  const phone = form === 'a phone';
  const Component = () => (
    <PagesProvider pages={PAGES}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [] }}>
        <div data-testid="menu">
          <Sidebar pages={PAGES} nav={nav} collapsed={form === 'the rail'} drawer={phone} onToggleCollapsed={() => {}} onNavigate={() => {}} />
          {phone && <BottomNav pages={PAGES} nav={nav} onMore={() => {}} moreOpen={false} />}
        </div>
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
  const root = screen.getByTestId('menu');
  const direct = hrefs(root);
  const more = within(root).queryByRole('button', { name: strings['nav.moreTools'] });
  if (more) fireEvent.click(more);
  const all = hrefs(root);
  cleanup();
  return { direct, all };
}

describe('every destination of Full under Simple', () => {
  it.each(FORMS)('%s: the same destinations, each once', async (form) => {
    const full = await menu(fullShellNav(), form);
    const simple = await menu(simpleShellTheme().nav, form);
    // Full itself lists every served page with a menu entry (the marketplace page is reached from Billing), so the
    // comparison cannot pass because both lost one.
    for (const p of PAGES) if (p.nav && p.id !== 'market') expect(full.all, p.id).toContain(p.path);
    expect([...simple.all].sort()).toEqual([...new Set(full.all)].sort());
    // Simple is shorter before More tools is opened, or this compares Full with itself. A phone's drawer has it open.
    if (form === 'a phone') expect(simple.direct).toEqual(simple.all);
    else expect(simple.direct.length).toBeLessThan(full.direct.length);
    for (const path of ['/billing', '/account', '/guide', '/support']) expect(simple.direct, path).toContain(path);
  });
});

describe('the account menu in the real shell', () => {
  const view = (name: string) => () => (
    <h1 data-hub-title tabIndex={-1}>
      {name}
    </h1>
  );
  const page = (id: string, name: string, group: string) =>
    definePage({ id, path: `/${id}`, title: 'title', layout: 'settings', load: async () => ({ default: view(name) }), status: 'ready', sensitive: false, strings: { title: name }, nav: { group, order: 0, icon: 'apps', label: 'title' } } as never) as PageManifest;
  const SHELL_PAGES = [page('home', 'Home', 'main'), page('account', 'Account', 'account'), page('billing', 'Billing', 'account'), page('programs', 'Programs', 'build')];

  /** The account menu's rows in the shell drawn under `ready`, in order. */
  async function accountRows(ready: 'full' | 'simple', width: number): Promise<string[]> {
    setViewport(width);
    bootFixtureCore();
    queryClient.clear();
    const stop = recordReadyThemes();
    try {
      act(() => void projectReadyTheme(`reach-${ready}-${width}`, { data: { hub_ready_theme: ready, hub_ready_theme_rev: 1 } }));
      const router = buildPageRouter(SHELL_PAGES, { queryClient, history: createMemoryHistory({ initialEntries: ['/home'] }) }, (ps, routed) => (
        <AppShell pages={ps} dock={null}>
          {routed}
        </AppShell>
      ));
      await act(async () => {
        render(
          <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
          </QueryClientProvider>,
        );
        await router.load();
      });
      await screen.findByRole('heading', { level: 1, name: 'Home' });
      // The shell asked for is the one drawn: More tools is Simple's alone (on a phone it is in the closed drawer).
      if (width === 1440) expect(screen.queryAllByRole('button', { name: strings['nav.moreTools'] })).toHaveLength(ready === 'simple' ? 1 : 0);
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings['top.account'] })); });
      const items = [...document.querySelectorAll('[role^="menuitem"]')];
      const signOut = items.find((el) => el.textContent?.trim() === strings['account.signOut']);
      expect(signOut, 'Sign out').toBeDefined();
      expect(signOut).not.toHaveAttribute('aria-disabled', 'true');
      return items.map((el) => (el.textContent ?? '').trim());
    } finally {
      cleanup();
      stop();
    }
  }

  it.each([1440, 390])('at %i px: the same rows as under Full, Sign out usable', async (width) => {
    const full = await accountRows('full', width);
    expect(await accountRows('simple', width)).toEqual(full);
  });
});
