// Simple hides nothing for good: every destination of Full's menu, taken from the pages this Hub really serves, is in
// Simple's menu or one press away in More tools, once each, in the open sidebar, on the rail and on a phone (tab bar
// plus drawer). Money, account and help stay outside More tools. The account menu keeps every row, Sign out included; a
// row only one of the two menus has stands elsewhere in the other's shell.
import '@app/fixtures';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore, queryClient } from '@core';
import { projectReadyTheme } from '@core/hubReadyTheme';
import { definePage, type PageManifest } from '@kit/page';
import { buildPageRouter } from '../app/pageRouter';
import { discoverPages, visiblePages } from '../app/pages';
import { AppShell } from './AppShell';
import { pickArea } from './areaHere';
import { AREAS, areaOf, standsAlone } from './areas';
import areaNames from './areas.strings.en.json';
import { AreasBar } from './AreasStrip';
import { BottomNav } from './BottomNav';
import { ShellDataProvider } from './context';
import { OFFERED } from './looks';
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
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

// The single notes, which the Notes page lists in the menu, are no destination of the menu.
vi.mock('../pages/notes/menu', () => ({ NoteLists: () => null }));

/** The pages a person's Hub serves, without their count readers (nothing is fetched here). */
const PAGES: readonly PageManifest[] = visiblePages(discoverPages().pages, { preview: false, only: '', fixtures: false }).map((p) => ({ ...p, navCount: undefined }));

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

// The areas take their lists from files of their pages: read once here, so no case waits for them.
const LIST_FILES = import.meta.glob(['../pages/*/menu.ts', '../pages/*/menu.tsx', '../pages/*/menuRows.ts']);
beforeAll(async () => { await Promise.all(Object.values(LIST_FILES).map((load) => load())); }, 120_000);
beforeEach(() => {
  __resetLoadSeams.set(false);
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  pickArea(null); // the area a phone's menu shows is kept for the process
  vi.unstubAllGlobals();
  localStorage.clear();
});

type Form = 'the open sidebar' | 'the rail' | 'a phone';
const FORMS: Form[] = ['the open sidebar', 'the rail', 'a phone'];
const hrefs = (root: ParentNode) => [...root.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')!);

/** The menu of `nav` in one form, on Home, with the phone's lower bar beside its drawer. */
async function draw(nav: ShellNav, form: Form) {
  setViewport(form === 'a phone' ? 390 : 1440);
  const phone = form === 'a phone';
  const Component = () => (
    <PagesProvider pages={PAGES}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [] }}>
        <div data-testid="menu">
          <Sidebar pages={PAGES} nav={nav} collapsed={form === 'the rail'} drawer={phone} onToggleCollapsed={() => {}} onNavigate={() => {}} />
          {phone && (nav === fullShellNav() ? <AreasBar pages={PAGES} open={false} onOpen={() => {}} /> : <BottomNav pages={PAGES} nav={nav} onMore={() => {}} moreOpen={false} />)}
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
  return { root: screen.getByTestId('menu'), router };
}

/** Simple's menu: what it links to at once, and with More tools open. */
async function simpleMenu(form: Form): Promise<{ direct: string[]; all: string[] }> {
  const { root } = await draw(simpleShellTheme().nav, form);
  const direct = hrefs(root);
  const more = within(root).queryByRole('button', { name: strings['nav.moreTools'] });
  if (more) fireEvent.click(more);
  const all = hrefs(root);
  cleanup();
  return { direct, all };
}

/** The served pages with a menu entry (the marketplace page is reached from Billing). */
const NAV = PAGES.filter((p) => p.nav && p.id !== 'market');
/** Whether a link opens the page or a place in it, and not only a form that makes something new there. */
function leadsTo(href: string, page: PageManifest): boolean {
  const [path = '', query = ''] = (href.split('#')[0] ?? '').split('?');
  return (path === page.path || path.startsWith(`${page.path}/`)) && !/(^|&)(new|make|win|drawer)=/.test(query);
}

/** An area's list can be a file of its own, loaded as the area is first shown. */
const LISTS = { timeout: 15_000 };

/** Full's menu shows the places of one area at a time. Goes through all areas the way each form does it (the open
 *  sidebar with the area's page, the rail with an arrow key on the sign, the phone with a press on it) and gives the
 *  pages no link led to. */
async function lostByFull(form: Form): Promise<string[]> {
  bootFixtureCore(); // the areas' lists read the account's own things
  const { root, router } = await draw(fullShellNav(), form);
  const seen = new Set<string>();
  const lost = (pages: readonly PageManifest[]) => {
    for (const href of hrefs(root)) seen.add(href);
    return pages.filter((p) => ![...seen].some((href) => leadsTo(href, p))).map((p) => p.id);
  };
  lost(NAV); // on Home: the strip, and the phone's lower bar
  for (const { id } of AREAS) {
    const pages = NAV.filter((p) => areaOf(p) === id);
    if (standsAlone(id) || !pages[0]) continue;
    const sign = root.querySelector(`[data-column="strip"] [data-area="${id}"]`);
    if (!sign) throw new Error(`no sign for ${id}`);
    if (form === 'the open sidebar') await act(async () => { router.history.push(pages[0]!.path); await router.load(); });
    else if (form === 'the rail') await act(async () => { fireEvent.keyDown(sign, { key: 'ArrowRight' }); });
    else await act(async () => { fireEvent.click(sign); });
    const panel = () => root.querySelector<HTMLElement>('[data-column="panel"]');
    await waitFor(() => expect(panel()?.querySelector('[role="heading"]')?.textContent, `${form}, ${id}`).toBe(areaNames[id]), LISTS);
    // Its folded last rows, "More in …", if it has any.
    const more = [...panel()!.querySelectorAll('button[aria-expanded="false"]')].find((b) => b.textContent?.includes(areaNames.more.replace('{{name}}', areaNames[id])));
    if (more) await act(async () => { fireEvent.click(more); });
    // The lists come after the panel.
    await waitFor(() => expect(lost(pages), `${form}, ${id}`).toEqual([]), LISTS);
  }
  const left = lost(NAV);
  cleanup();
  return left;
}

describe('every destination of Full under Simple', () => {
  it.each(FORMS)('%s: the same destinations, each once', async (form) => {
    // Full itself leads to every served page with a menu entry, so the comparison cannot pass because both lost one.
    expect(await lostByFull(form)).toEqual([]);
    const simple = await simpleMenu(form);
    // The same pages in Simple, one row each, and the servers one can get, which Full has as a tile and a row.
    expect([...simple.all].sort()).toEqual([...NAV.map((p) => p.path), '/plans'].sort());
    // Simple is short before More tools is opened. A phone's drawer has it open.
    if (form === 'a phone') expect(simple.direct).toEqual(simple.all);
    else expect(simple.direct.length).toBeLessThan(simple.all.length);
    for (const path of ['/billing', '/account', '/guide', '/support']) expect(simple.direct, path).toContain(path);
  }, 120_000);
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

  interface Rows {
    /** The account menu's rows, in order: each one's key and words. */
    rows: [key: string, text: string][];
    /** The names of what stands in the top bar. */
    bar: string[];
  }
  /** The account menu in the shell drawn under `ready`, on Account, whose menu Full shows with its places. */
  async function accountRows(ready: 'full' | 'simple', width: number): Promise<Rows> {
    setViewport(width);
    bootFixtureCore();
    queryClient.clear();
    const stop = recordReadyThemes();
    try {
      act(() => void projectReadyTheme(`reach-${ready}-${width}`, { data: { hub_ready_theme: ready, hub_ready_theme_rev: 1 } }));
      const router = buildPageRouter(SHELL_PAGES, { queryClient, history: createMemoryHistory({ initialEntries: ['/account'] }) }, (ps, routed) => (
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
      await screen.findByRole('heading', { level: 1, name: 'Account' });
      // The shell asked for is the one drawn: More tools is Simple's alone (on a phone it is in the closed drawer).
      if (width === 1440) expect(screen.queryAllByRole('button', { name: strings['nav.moreTools'] })).toHaveLength(ready === 'simple' ? 1 : 0);
      const header = document.querySelector('header')!;
      // On a phone the menu is drawn once somebody opens it.
      const sidebar = document.querySelector<HTMLElement>('[data-hub-sidebar]');
      const bar = [...header.querySelectorAll('a, button')].map((el) => el.getAttribute('aria-label') ?? (el.textContent ?? '').trim());
      // Full has it in its menu, under the person's name; a phone and Simple in the top bar.
      const button = ready === 'full' && width === 1440
        ? within(sidebar!).getByRole('button', { name: new RegExp(`, ${strings['top.account']}$`) })
        : within(header).getByRole('button', { name: strings['top.account'] });
      await act(async () => { fireEvent.click(button); });
      const text = (el: Element) => (el.textContent ?? '').trim();
      const rowsNow = () => [...document.querySelectorAll('[role^="menuitem"]')];
      // A row of the menu, or the button below its rows. What is in Full's menu loads as it is first opened (account/PersonMenu.tsx).
      const signOuts = () => [...rowsNow(), ...document.querySelectorAll('button')].filter((el) => text(el) === strings['account.signOut']);
      await waitFor(() => expect(signOuts(), 'Sign out').toHaveLength(1), LISTS);
      const items = rowsNow(), signOut = signOuts();
      expect(signOut[0]).not.toHaveAttribute('aria-disabled', 'true');
      expect(signOut[0]).not.toHaveAttribute('disabled');
      // The two links to Hoody by the name that is read out: Full's draws the place alone under the heading "Hoody".
      const words = (el: Element) => (el.getAttribute('data-key')?.startsWith('social-') ? el.getAttribute('aria-label') : null) ?? text(el);
      return { rows: items.map((el) => [el.getAttribute('data-key') ?? '', words(el)]), bar };
    } finally {
      cleanup();
      stop();
    }
  }

  const SOCIAL_NAMES: Readonly<Record<string, string>> = { 'social-x': strings['social.x'], 'social-github': strings['social.github'] };

  it.each([1440, 390])('at %i px: the same rows as under Full, or their place outside the menu, Sign out usable', async (width) => {
    const full = await accountRows('full', width);
    const simple = await accountRows('simple', width);
    const has = (menu: Rows, key: string) => menu.rows.some(([k]) => k === key);
    // What both have is the same, word for word. The order is each menu's own: Full's has named groups (account/PersonBody.tsx), Simple's the
    // classic blocks (Switchers.tsx). Sign out is the last row of both.
    const shared = simple.rows.filter(([key]) => has(full, key));
    const inFull = full.rows.filter(([key]) => has(simple, key));
    const byKey = (rows: Rows['rows']) => [...rows].sort(([a], [b]) => (a < b ? -1 : 1));
    expect(byKey(shared)).toEqual(byKey(inFull));
    expect([shared, inFull].map((rows) => rows[rows.length - 1]![0])).toEqual(['signout', 'signout']);
    expect(shared.map(([key]) => key)).toEqual(expect.arrayContaining(['light', 'dark', 'system', 'look', 'settings', 'billing', 'perf', 'docs', 'news', 'keys']));
    // Simple's own row: the person's name leads to Account; in Full's menu it is a heading over the row of that name.
    expect(simple.rows.map(([key]) => key).filter((key) => !has(full, key))).toEqual(['head']);
    // Full's own rows: the pictures of the looks (behind the Look row in both), the language, which Simple has in its bar, the SDK, which is
    // the same address as GitHub's, and the links to Hoody where Simple's bar has room for them.
    const fullOnly = full.rows.map(([key]) => key).filter((key) => !has(simple, key));
    const looks = OFFERED.filter((x) => has(full, x));
    expect(looks.length).toBeGreaterThan(0);
    expect(fullOnly.filter((key) => !(key in SOCIAL_NAMES))).toEqual([...looks, 'language', 'sdk']);
    expect(has(simple, 'social-github') || simple.bar.includes(SOCIAL_NAMES['social-github']!), 'the SDK').toBe(true);
    if (width === 1440) expect(simple.bar.some((name) => name.startsWith('Language: '))).toBe(true);
    for (const key of fullOnly) if (key in SOCIAL_NAMES) expect(simple.bar, key).toContain(SOCIAL_NAMES[key]);
  });
});
