// A ready-made theme reaches the page: the real shell around the real Home (no `fxhome`, no provider of the test's own).
// "simple" draws Simple's own cards, the person's saved order, shown and hidden cards stay theirs, and "full" brings
// their Home back as it was, on a desktop and on a phone (readyTheme.homeAr.test.tsx: in Arabic). A reset load draws
// Full's Home.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@app/testing';
import { accountPref, bootFixtureCore, queryClient } from '@core';
import { projectReadyTheme } from '@core/hubReadyTheme';
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { fixtureStore, loadCoreRules } from '../app/fixtures';
import { buildPageRouter } from '../app/pageRouter';
import computers from '../pages/computers/page';
import computerStrings from '../pages/computers/strings.en.json';
import home from '../pages/home/page';
import { parsePrefs, type Prefs } from '../pages/home/logic';
import nowStrings from '../pages/home/now/strings.en.json';
import strings from '../pages/home/strings.en.json';
import '../pages/home/testWaits';
import { AppShell } from './AppShell';
import { pageReady } from './preload';
import { recordReadyThemes } from './readyTheme';
import { __resetLoadSeams } from './resetLoad';
import { choosePageOnly } from './themeSwitch';
import type * as Documents from '@kit/theme/v3/documents';

/** The page layouts of Full built on the way to the page: which pages, and how often all of them at once. */
const built = vi.hoisted(() => ({ pages: [] as string[], all: 0 }));
vi.mock('@kit/theme/v3/documents', async (orig) => {
  const mod = await orig<typeof Documents>();
  return {
    ...mod,
    fullPage: (...a: Parameters<typeof mod.fullPage>) => (built.pages.push(a[1]), mod.fullPage(...a)),
    fullPages: (...a: Parameters<typeof mod.fullPages>) => (built.all++, mod.fullPages(...a)),
  };
});
vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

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

const PAGES = [home, computers];
const prefs = () => accountPref('hub_home_v1', parsePrefs);

async function open(width: number, saved?: Partial<Prefs>) {
  setViewport(width);
  fixtureStore.set({ state: null, latency: 'instant' });
  const rules = await loadCoreRules(PAGES.map((p) => p.id), null);
  await Promise.all(PAGES.map((p) => pageReady(p)));
  bootFixtureCore({ rules });
  queryClient.clear();
  const router = buildPageRouter(PAGES, { queryClient, history: createMemoryHistory({ initialEntries: ['/home'] }) }, (ps, routed) => (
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
  await formDrawn();
  if (!saved) return;
  act(() => void expect(prefs().set({ ...prefs().get(), ...saved })).toBe(true));
}

/** The cards' titles, in the order Home draws them. */
const titles = () => [...document.querySelectorAll('main section h2')].map((h) => h.textContent ?? '');
/** A card Simple leaves out, and one it keeps. */
const SHORTCUTS = strings['keys.title'];
const COMPUTER = computerStrings['widget.title'];
/** Full draws the overview's own form (pages/home/now): who works and what is finished, each under its title, and no cards. */
const FORM = [nowStrings.works, nowStrings.done];
const inTitles = (name: string) => titles().some((x) => x.startsWith(name));
const formDrawn = () => waitFor(() => expect(FORM.filter((x) => !inTitles(x))).toEqual([]));
/** Simple draws cards and nothing of Full's form: Shortcuts is left out, not behind a row. */
const expectNoForm = () => {
  expect(FORM.filter(inTitles)).toEqual([]);
  expect(screen.queryByRole('button', { name: new RegExp(`^${SHORTCUTS}`) })).toBeNull();
};

let rev = 100;
const give = (ready: 'full' | 'simple') => act(() => void projectReadyTheme('u1', { data: { hub_ready_theme: ready, hub_ready_theme_rev: ++rev } }));

const offs: Array<() => void> = [];
beforeEach(() => {
  built.all = 0; // `pages` stays: a page's layout is built once for the whole file
  localStorage.clear();
  __resetLoadSeams.set(false);
  offs.push(recordReadyThemes());
});
afterEach(() => {
  while (offs.length) offs.pop()!();
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  __resetLoadSeams.set(false);
});

describe('Simple on Home', () => {
  it.each([
    ['a desktop', 1440],
    ['a phone', 390],
  ])('%s: Simple leaves out Shortcuts and keeps Your computer; Full brings the same cards back in the same order', async (_where, width) => {
    const builtBefore = built.pages.length;
    await open(width);
    const before = titles();
    // Under Full, Home draws itself: no page layout is built at all.
    expect(built.pages.length).toBe(builtBefore);
    expect(built.all).toBe(0);
    give('simple');
    await waitFor(() => expect(titles()).toContain(COMPUTER));
    expect(titles()).not.toContain(SHORTCUTS);
    expectNoForm();
    // Under Simple, Home asks for its own layout only (built once for the whole file).
    expect([...new Set(built.pages)]).toEqual(['home']);
    give('full');
    await formDrawn();
    await waitFor(() => expect(titles()).toEqual(before));
  });

  it('what the person chose stays theirs under Simple, and comes back whole under Full; the theme stores nothing', async () => {
    await open(1440, { order: ['home:keys', 'computers:your-computer'], hidden: ['computers:your-computer'], shown: ['home:keys'] });
    const before = titles();
    // Without `seen`: the time of this visit, which the overview writes by itself whatever the theme (what is finished since then).
    const stored = () => { const { seen: _seen, ...rest } = prefs().get(); return JSON.stringify(rest); };
    const saved = stored();
    give('simple');
    // The person's own show and hide beat the theme, which leaves Shortcuts out and keeps Your computer.
    await waitFor(() => expect(document.querySelector('main [data-flow]')).not.toBeNull());
    expect(titles()).toContain(SHORTCUTS);
    expect(titles()).not.toContain(COMPUTER);
    give('full');
    await waitFor(() => expect(titles()).toEqual(before));
    expect(stored()).toBe(saved);
  });

  it('a reset load draws Full\'s Home whatever the account says', async () => {
    __resetLoadSeams.set(true);
    await open(1440);
    const before = titles();
    give('simple');
    expect(titles()).toEqual(before);
    // Picking Simple there ends the reset: the page draws it at once.
    act(() => choosePageOnly('simple'));
    await waitFor(() => expect(titles()).toContain(COMPUTER));
    expect(titles()).not.toContain(SHORTCUTS);
    expectNoForm();
  });
});
