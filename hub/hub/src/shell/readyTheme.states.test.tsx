// What Home must always say stays under Simple: the real shell and the real Home, in the states where something waits for
// the person or went wrong. Simple may drop cards, never one of these. Each case is read under Full first, so a fixture
// that no longer draws the state fails there and not silently under Simple.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@app/testing';
import { bootFixtureCore, queryClient } from '@core';
import { projectReadyTheme } from '@core/hubReadyTheme';
import restart from '@kit/states/RestartComputer.strings.en.json';
import kitStates from '@kit/states/strings.en.json';
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { fixtureStore, loadCoreRules } from '../app/fixtures';
import { buildPageRouter } from '../app/pageRouter';
import billing from '../pages/billing/page';
import bots from '../pages/bots/page';
import computers from '../pages/computers/page';
import home from '../pages/home/page';
import strings from '../pages/home/strings.en.json';
import '../pages/home/testWaits';
import programs from '../pages/programs/page';
import { AppShell } from './AppShell';
import { pageReady } from './preload';
import { recordReadyThemes } from './readyTheme';
import { __resetLoadSeams } from './resetLoad';
import shellStrings from './strings.en.json';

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

// Programs is in none of Simple's groups, so More tools (Simple's mark in the shell) is drawn.
const PAGES = [home, computers, bots, billing, programs];

async function open(state: string, o: { computer?: false } = {}) {
  setViewport(1440);
  fixtureStore.set({ state, latency: 'instant' });
  // Home's state first: core takes the first rule that matches.
  const rules = [...(await loadCoreRules(['home'], state)), ...(await loadCoreRules(['computers', 'bots'], null))];
  await pageReady(home);
  bootFixtureCore({ rules, ...(o.computer === false && { target: null }) });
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
}

let rev = 0;
async function drawSimple() {
  act(() => void projectReadyTheme('states', { data: { hub_ready_theme: 'simple', hub_ready_theme_rev: ++rev } }));
  await screen.findByRole('button', { name: shellStrings['nav.moreTools'] });
}
const main = () => document.getElementById('hub-main')!;
/** Whether the page (never the menu or the top bar) shows these words. */
const says = (text: string | RegExp) => (typeof text === 'string' ? main().textContent?.includes(text) : text.test(main().textContent ?? '')) === true;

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

describe('Simple keeps what Home must say', () => {
  it.each([
    ['the computer list could not be read', 'failed', strings['failed.title'], strings['failed.body'], {}],
    ['a realm without computers', 'emptyRealm', /has no computers yet/, strings['empty.body'], {}],
    ['a reserved payment', 'paidReserved', kitStates['availability.paidReserved'], kitStates['availability.reservations'], {}],
    ['a server being replaced', 'replacing', kitStates['availability.replacing'], kitStates['availability.servers'], {}],
  ] as const)('%s', async (_what, state, first, second, o) => {
    await open(state, o);
    await waitFor(() => expect([says(first), says(second)], 'under Full').toEqual([true, true]));
    await drawSimple();
    await waitFor(() => expect([says(first), says(second)], 'under Simple').toEqual([true, true]));
  });

  // The overview of Full shows every computer of the realm, so there is nothing to choose; Simple's page is about one of them, and says so.
  it('no computer chosen', async () => {
    await open('pickOne', { computer: false });
    await waitFor(() => expect([says('atlas'), says('orion')], 'under Full').toEqual([true, true]));
    expect(says(strings['pick.title'])).toBe(false);
    await drawSimple();
    await waitFor(() => expect([says(strings['pick.title']), says(strings['pick.body']), says('atlas'), says('orion')], 'under Simple').toEqual([true, true, true, true]));
  });

  it('Needs you: every line and its action, above the cards', async () => {
    await open('attention');
    const region = () => screen.findByRole('region', { name: strings['needs.title'] });
    // A line's action is a link; the new version's alone is a button (Restart asks first, on this page).
    const action = (el: Element) => (el.getAttribute('data-need') === 'version' ? [...el.querySelectorAll('button')].at(-1)?.textContent : el.querySelector('a[href]')?.getAttribute('href')) ?? null;
    const lines = async () => [...(await region()).querySelectorAll('[data-need]')].map((el) => [el.getAttribute('data-need'), action(el)]);
    // The new version of atlas comes from its project's answer, the waiting Bot from the shell's own read after the computers,
    // and a fourth thing that waits after both: every line with its action.
    await waitFor(async () => expect(await lines()).toHaveLength(4));
    const full = await lines();
    expect(full.map(([need]) => need)).toEqual(expect.arrayContaining(['bots', 'computers']));
    expect(full[0]).toEqual(['version', restart['ask.go']]);
    expect(full.every(([, does]) => !!does)).toBe(true);
    await drawSimple();
    // Simple shows the first three, the restart before all, and the rest behind one press that says how many there are.
    await waitFor(async () => expect(await lines()).toEqual(full.slice(0, 3)));
    fireEvent.click(within(await region()).getByRole('button', { name: strings['needs.all'].replace('{{n}}', '4') }));
    await waitFor(async () => expect(await lines()).toEqual(full));
    const cards = main().querySelector('[data-flow]')!;
    expect((await region()).compareDocumentPosition(cards) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(cards.contains(await region())).toBe(false);
  });
});
