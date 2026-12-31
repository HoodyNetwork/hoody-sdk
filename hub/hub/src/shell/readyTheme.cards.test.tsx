// Which cards Simple's Home shows, by name and in order: Your computer, Bots and Email, and a person's own web widget;
// none of the rest. What the person arranged (order, a card shown, a card hidden) holds under Simple. The real shell
// around the real Home; the other Simple tests mount one card's page only.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, waitFor } from '@app/testing';
import { accountPref, bootFixtureCore, queryClient } from '@core';
import { projectReadyTheme } from '@core/hubReadyTheme';
import { FIXTURE_REALM } from '@core/transport';
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { fixtureStore, loadCoreRules } from '../app/fixtures';
import { buildPageRouter } from '../app/pageRouter';
import billing from '../pages/billing/page';
import billingStrings from '../pages/billing/strings.en.json';
import bots from '../pages/bots/page';
import botsStrings from '../pages/bots/strings.en.json';
import computers from '../pages/computers/page';
import computerStrings from '../pages/computers/strings.en.json';
import home from '../pages/home/page';
import nowStrings from '../pages/home/now/strings.en.json';
import { parsePrefs, type Prefs } from '../pages/home/logic';
import start from '../pages/home/parts/start.strings.en.json';
import strings from '../pages/home/strings.en.json';
import '../pages/home/testWaits';
import { parseWidgets } from '../pages/home/widgets/model';
import mail from '../pages/mail/page';
import mailStrings from '../pages/mail/strings.en.json';
import notifications from '../pages/notifications/page';
import noticeStrings from '../pages/notifications/strings.en.json';
import { AppShell } from './AppShell';
import { pageReady } from './preload';
import { recordReadyThemes } from './readyTheme';
import { __resetLoadSeams } from './resetLoad';

vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

const COMPUTER = computerStrings['widget.title'];
const BOTS = botsStrings['widget.title'];
const EMAIL = mailStrings['widget.title'];
const BILLING = billingStrings['widget.title'];
const NOTICES = noticeStrings['widget.title'];
const SHORTCUTS = strings['keys.title'];
const ACTIONS = strings['actions.title'];
/** A web widget of the person's own. */
const WEB = 'Team wall';
const KNOWN = [COMPUTER, BOTS, EMAIL, BILLING, NOTICES, SHORTCUTS, ACTIONS, WEB];

const PAGES = [home, computers, bots, mail, billing, notifications];
const prefs = () => accountPref('hub_home_v1', parsePrefs);
const webWidgets = () => accountPref('hub_homew_v1', parseWidgets, { scope: 'account+realm' });

/** The cards drawn, in the order of the page, each by its title (a title may carry its count: "Bots 3"). */
const cards = () =>
  [...document.querySelectorAll('#hub-main section h2')].flatMap((h) => {
    const text = (h.textContent ?? '').trim();
    const name = KNOWN.find((k) => text === k || new RegExp(`^${k}\\s*\\d`).test(text));
    return name ? [name] : [];
  });

/** `state`: a fixture state of the pages that have it (Home's `newAccount`: one computer made just now, no Bot). */
async function open(saved: Partial<Prefs> = {}, state: string | null = null) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 });
  vi.stubGlobal('matchMedia', (q: string) => {
    const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
    const matches = m ? (m[1] === '<' ? 1440 < Number(m[2]) : 1440 >= Number(m[2])) : false;
    return { matches, media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false };
  });
  fixtureStore.set({ state, latency: 'instant' });
  const rules = await loadCoreRules(PAGES.map((p) => p.id), state);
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
  act(() => {
    const url = 'https://p-0123456789abcdef01234567-agent-1.srv.fixture.invalid/app';
    expect(webWidgets().set({ v: 1, items: [{ id: 'abcd1234', url, size: 'm', name: WEB }] }, FIXTURE_REALM)).toBe(true);
    expect(prefs().set({ ...prefs().get(), ...saved })).toBe(true);
  });
}

let rev = 100;
const give = (ready: 'full' | 'simple') => act(() => void projectReadyTheme('cards', { data: { hub_ready_theme: ready, hub_ready_theme_rev: ++rev } }));

const offs: Array<() => void> = [];
beforeEach(() => {
  localStorage.clear();
  __resetLoadSeams.set(false);
  offs.push(recordReadyThemes());
});
afterEach(() => {
  while (offs.length) offs.pop()!();
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it('Simple shows Your computer, Bots, Email and the person\'s web widget, in that order, and no other card', async () => {
  await open();
  // Full draws the overview (pages/home/now), whose lists take the cards' place: of these only the person's own widget stands there.
  await waitFor(() => expect(cards()).toEqual([WEB]));
  const full = cards();
  give('simple');
  await waitFor(() => expect(cards()).toEqual([COMPUTER, BOTS, EMAIL, WEB]));
  give('full');
  await waitFor(() => expect(cards()).toEqual(full));
});

it('Start here stands above the cards in Full and in Simple; hidden, it is in neither', async () => {
  // A person on the first day whose computer was not opened yet.
  await open({ onboarding: true, introHidden: true }, 'newAccount');
  await waitFor(() => expect(cards()).toContain(WEB));
  const list = () => document.querySelector(`#hub-main ol[aria-label="${start.title}"]`);
  const above = (title: string) => {
    const first = [...document.querySelectorAll('#hub-main section h2')].find((h) => (h.textContent ?? '').startsWith(title))!;
    return !!list() && !!(list()!.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING);
  };
  await waitFor(() => expect(above(WEB)).toBe(true));
  give('simple');
  await waitFor(() => expect(cards()).toEqual([COMPUTER, BOTS, EMAIL, WEB]));
  expect(above(COMPUTER)).toBe(true);
  act(() => void prefs().set({ ...prefs().get(), checklistHidden: true }));
  await waitFor(() => expect(list()).toBeNull());
  give('full');
  await waitFor(() => expect(cards()).not.toContain(COMPUTER));
  expect(list()).toBeNull();
});

it('Simple picked by someone who had hidden every card it keeps: Home says so, with the way back', async () => {
  await open({ hidden: ['computers:your-computer', 'bots:bots', 'mail:mail'] });
  act(() => void webWidgets().set({ v: 1, items: [] }, FIXTURE_REALM));
  const main = document.getElementById('hub-main')!;
  await waitFor(() => expect(main).toHaveTextContent(nowStrings.works), { timeout: 10_000 });
  await waitFor(() => expect(cards()).toEqual([]));
  expect(main).not.toHaveTextContent(strings['widget.empty']);
  give('simple');
  await waitFor(() => expect(main).toHaveTextContent(strings['widget.empty']));
  expect(cards()).toEqual([]);
});

it('the person\'s own order, shown card and hidden card hold under Simple', async () => {
  // Shortcuts is a card Simple leaves out and the person asked for; Bots is one it keeps and the person hid.
  await open({ order: ['home:keys', 'mail:mail', 'computers:your-computer'], shown: ['home:keys'], hidden: ['bots:bots'] });
  await waitFor(() => expect(cards()).toContain(WEB));
  give('simple');
  await waitFor(() => expect(cards()).toEqual([SHORTCUTS, EMAIL, COMPUTER, WEB]));
});
