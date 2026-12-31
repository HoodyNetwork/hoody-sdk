// readyTheme.home.test.tsx's first case on an Arabic phone, with the Arabic texts really loaded. A strings table is read
// in the language settled when it first loads (app/lang-boot.ts), so Arabic is settled before any import of this file
// runs, and the case has a file of its own.
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@app/testing';
import { bootFixtureCore, queryClient } from '@core';
import { projectReadyTheme } from '@core/hubReadyTheme';
import { hubDir, hubLanguage } from '@kit/lang';
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { fixtureStore, loadCoreRules } from '../app/fixtures';
import { buildPageRouter } from '../app/pageRouter';
import computers from '../pages/computers/page';
import computersAr from '../pages/computers/strings.ar.json';
import home from '../pages/home/page';
import nowAr from '../pages/home/now/strings.ar.json';
import homeAr from '../pages/home/strings.ar.json';
import '../pages/home/testWaits';
import { AppShell } from './AppShell';
import { pageReady } from './preload';
import { recordReadyThemes } from './readyTheme';
import shellAr from './strings.ar.json';

vi.hoisted(() => {
  vi.resetModules(); // the shared test setup has loaded lang-boot.ts already, in English
});
// The real lang-boot.ts draws in English when a translation takes longer than its 8 s: right for a visitor, but on a
// busy machine it would decide this test. Here the same tables are waited for as long as they take.
vi.mock('../app/lang-boot', async () => {
  const languages = (await import('virtual:hub-languages')).default;
  const { startLanguage } = await import('../app/lang-start');
  startLanguage('ar', (await languages.ar!()).default, Object.keys(languages));
  return { localized: (await import('@kit/lang')).localized };
});
vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

const PAGES = [home, computers];
/** A card Simple leaves out, and one it keeps. */
const SHORTCUTS = homeAr['keys.title'];
const COMPUTER = computersAr['widget.title'];
const titles = () => [...document.querySelectorAll('main section h2')].map((h) => h.textContent ?? '');
/** Full draws the overview's own form (pages/home/now): who works and what is finished, each under its title, and no cards. */
const FORM = [nowAr.works, nowAr.done];
const inTitles = (name: string) => titles().some((x) => x.startsWith(name));
const quietRow = () => screen.getAllByRole('button').filter((b) => (b.textContent ?? '').startsWith(SHORTCUTS));
const formDrawn = () => waitFor(() => expect(FORM.filter((x) => !inTitles(x))).toEqual([]));
const give = (ready: 'full' | 'simple', rev: number) => act(() => void projectReadyTheme('u1', { data: { hub_ready_theme: ready, hub_ready_theme_rev: rev } }));

let stop: (() => void) | undefined;
afterEach(() => {
  stop?.();
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

it('an Arabic phone: Simple leaves out Shortcuts and keeps Your computer; Full brings the same cards back in the same order', async () => {
  expect([hubLanguage(), hubDir()]).toEqual(['ar', 'rtl']);
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  vi.stubGlobal('matchMedia', (q: string) => {
    const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
    const matches = m ? (m[1] === '<' ? 390 < Number(m[2]) : 390 >= Number(m[2])) : false;
    return { matches, media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false };
  });
  stop = recordReadyThemes();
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
  expect(screen.getByText(shellAr.skipToContent)).toBeInTheDocument();
  const before = titles();
  give('simple', 101);
  await waitFor(() => expect(titles()).toContain(COMPUTER));
  expect(titles()).not.toContain(SHORTCUTS);
  expect(FORM.filter(inTitles)).toEqual([]);
  expect(quietRow()).toEqual([]);
  give('full', 102);
  await formDrawn();
  await waitFor(() => expect(titles()).toEqual(before));
});
