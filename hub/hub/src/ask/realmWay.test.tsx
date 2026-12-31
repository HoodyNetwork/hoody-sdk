// A realm picked at the top that does not hold the computer: the panel leads on with one press, and the words not sent yet come along.
// drawn: the way runs from the blocked panel through core's switch to the box of another slot, so no logic test shows it
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, configure, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore, capture, chooseComputer, CoreQueryProvider, fixtureWorld, useCore } from '@core';
import { probeRoute, switchTo } from '@core/realm';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { openAskDock, resetAskForTests } from '@kit/ask';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { PagesProvider } from '../shell/pageLinks';
import { AskPanel } from './AskPanel';
import { draftFresh, draftGet, draftSet, dropUntouchedPrefills, markDraftFresh, notePrefill, purgeDrafts } from './drafts';
import type { AskEngine } from './engine';
import { resetPageForTests } from './journal/pageReset';
import { setPanelView } from './panelView';
import { realmThatWorks, useRealmWay, wordsArrive } from './realmWay';
import { allEngines, resetRegistryForTests } from './registry';
import strings from './strings.en.json';

configure({ asyncUtilTimeout: 8000 });
vi.setConfig({ testTimeout: 30_000 });

const [A, B, C] = ['a'.repeat(24), 'b'.repeat(24), 'c'.repeat(24)];
const facts = (computer: string[] | null, allowed: string[] | null = null, pinned: string | null = null) => ({ computer, allowed, pinned });

describe('the realm to switch to', () => {
  it.each([
    ["the computer's own", facts([B]), A, B],
    ['the first the login may use', facts([B, C], [C]), A, C],
    ['the one the agent is kept to', facts([B, C], null, C), B, C],
    ['one without a row in the menu: All realms', facts(['d'.repeat(24)]), A, 'all'],
    ['a computer in no realm: All realms', facts([]), A, 'all'],
    ['the realms were not read: none', facts(null), A, null],
    ['a login limited to realms without the computer: none', facts([B], [C]), A, null],
    ['All realms is picked and does not work: none', facts([B], [C]), 'all', null],
  ])('%s', (_, f, picked, want) => { expect(realmThatWorks(f, picked, [A, B, C])).toBe(want); });
});

const atlas = fixtureWorld.computers[0] as unknown as { id: string; name: string; realm_ids: string[] };
const own = atlas.realm_ids[0]!;
const elsewhere = ['f1', 'f2', 'f3', 'f4'].map((x) => x.repeat(12)).find((r) => !atlas.realm_ids.includes(r))!;
const pg = (id: string) => ({ id, path: `/${id}`, title: id, nav: { section: 'main', order: 1 } }) as unknown as PageManifest;

beforeEach(() => { localStorage.clear(); resetApproversForTests(); resetAskForTests(); act(() => { setPanelView({ k: 'new' }); }); });
afterEach(() => { cleanup(); purgeDrafts(null); resetRegistryForTests(); resetApproversForTests(); resetPageForTests(); window.history.replaceState(null, '', '/'); });

async function open(canSwitch = true) {
  // The switch asks the new realm for its projects first.
  bootFixtureCore({ realm: elsewhere, rules: [{ route: probeRoute, answer: () => ({ status: 200, body: { statusCode: 200, data: [] } }) }] });
  act(() => { chooseComputer(atlas as never); });
  const Page = () => {
    const { realm } = useCore();
    const shell: ShellData = {
      realms: [own, elsewhere].map((id) => ({ id, name: id.slice(0, 2) })) as ShellData['realms'], realmId: realm,
      computers: [{ id: atlas.id, name: atlas.name, running: true }] as ShellData['computers'],
      ...(canSwitch ? { setRealm: (r: string) => void switchTo(r) } : {}),
    };
    return <PagesProvider pages={[pg('ai')]}><ShellDataProvider value={shell}><CoreQueryProvider><AskPanel /></CoreQueryProvider></ShellDataProvider></PagesProvider>;
  };
  const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createMemoryHistory({ initialEntries: ['/ai'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  await screen.findByText(strings['ask.realmNeeded']);
}

describe('the panel in a realm without the computer', () => {
  it('one press switches to its realm, and the question comes along unsent', async () => {
    await open();
    act(() => { openAskDock({ text: 'Which programs use the most memory?', source: atlas.name, computer: atlas.id }); });
    await userEvent.click(await screen.findByRole('button', { name: strings['ask.realmSwitch'] }));
    // No list of computers was read here, so the switch lets go of the computer; the shell chooses it again from the list.
    await waitFor(() => expect(capture().realm).toBe(own));
    act(() => { chooseComputer(atlas as never); });
    const box = await screen.findByRole('textbox');
    await waitFor(() => expect(box).toHaveValue('Which programs use the most memory?'));
    expect(screen.queryByText(strings['ask.realmNeeded'])).toBeNull();
    const now = allEngines().find((e) => e.slot.computer === atlas.id && e.slot.realm === own)!;
    expect(now.hasConversation()).toBe(false);
  });

  it('a session that cannot switch gets no button', async () => {
    await open(false);
    expect(screen.queryByRole('button', { name: strings['ask.realmSwitch'] })).toBeNull();
  });
});

describe('the words that go along', () => {
  const at = (realm: string) => ['u', 'p', 'c', realm].join('|');
  const engAt = (realm: string) => ({ realmFacts: facts([B]), slot: { account: 'u', project: 'p', computer: 'c', realm } }) as unknown as AskEngine;
  /** Presses the button in realm A; `turn` stands in for the switch it starts. */
  function press(turn: () => void = () => void switchTo(B)) {
    const shell = { realms: [A, B, C].map((id) => ({ id, name: id })), setRealm: turn } as unknown as ShellData;
    const { result, unmount } = renderHook(() => useRealmWay(engAt(A), 'ask.realmNeeded'), { wrapper: ({ children }) => <ShellDataProvider value={shell}>{children}</ShellDataProvider> });
    act(() => { result.current!.press(); });
    unmount();
  }
  /** A page's text after what stands in the box, as the panel writes it. */
  function pageText(k: string, text: string) {
    const owed = draftFresh(k), cur = draftGet(k) ?? '';
    const whole = cur.trim() ? `${cur.replace(/\s+$/, '')}\n${text}` : text;
    draftSet(k, whole);
    markDraftFresh(k, true);
    notePrefill(k, cur, whole, owed, null);
  }
  beforeEach(() => { bootFixtureCore({ realm: A, rules: [{ route: probeRoute, answer: () => ({ status: 200, body: { statusCode: 200, data: [] } }) }] }); purgeDrafts(null); wordsArrive(at(C), true); });

  it("a person's own words stay when the panel closes, the page's text under them goes", () => {
    draftSet(at(A), 'my own words');
    pageText(at(A), 'page text');
    press();
    expect(wordsArrive(at(B), false)).toBe(true);
    expect(draftGet(at(B))).toBe('my own words\npage text');
    expect(draftGet(at(A))).toBe('');
    dropUntouchedPrefills();
    expect(draftGet(at(B))).toBe('my own words');
    expect(draftFresh(at(B))).toBe(true);
  });

  it('they stand after what waits there, and both stay', () => {
    draftSet(at(B), 'from before');
    draftSet(at(A), 'my own words');
    pageText(at(A), 'page text');
    press();
    wordsArrive(at(B), false);
    expect(draftGet(at(B))).toBe('from before\nmy own words\npage text');
    dropUntouchedPrefills();
    expect(draftGet(at(B))).toBe('from before\nmy own words');
  });

  it.each([['typed words', false], ["another page's text", true]])("a page's text that waits there untouched gives way to %s", (_, page) => {
    draftSet(at(B), 'from before');
    pageText(at(B), 'old page text');
    if (page) pageText(at(A), 'coming'); else draftSet(at(A), 'coming');
    press();
    wordsArrive(at(B), false);
    expect(draftGet(at(B))).toBe('from before\ncoming');
    dropUntouchedPrefills();
    expect(draftGet(at(B))).toBe(page ? 'from before' : 'from before\ncoming');
  });

  it('another realm opened where no conversation shows it: the words stay', async () => {
    draftSet(at(A), 'first');
    // The switch the press starts fails: the realm stays.
    press(() => {});
    await act(async () => { await switchTo(C); });
    expect(capture().realm).toBe(C);
    expect(wordsArrive(at(B), false)).toBe(false);
    expect(draftGet(at(A))).toBe('first');
  });

  it("a page's text alone goes again and owes nothing", () => {
    pageText(at(A), 'page text');
    press();
    wordsArrive(at(B), false);
    expect(draftFresh(at(B))).toBe(true);
    dropUntouchedPrefills();
    expect(draftGet(at(B))).toBe('');
    expect(draftFresh(at(B))).toBe(false);
  });

  it('after a failed switch a later draft stays where it was written', () => {
    draftSet(at(A), 'first');
    press();
    draftSet(at(A), 'written later');
    void switchTo(B);
    expect(wordsArrive(at(B), false)).toBe(false);
    expect(draftGet(at(A))).toBe('written later');
  });

  it('the same words still come along when the switch is tried again', () => {
    draftSet(at(A), 'first');
    press();
    void switchTo(B);
    expect(wordsArrive(at(B), false)).toBe(true);
    expect(draftGet(at(B))).toBe('first');
  });

  it.each([['the place they leave takes a message after all', A, true, false], ['another realm was opened instead', C, false, false], ['the place they leave is checked again', A, false, true]] as const)('%s', (_, realm, canAsk, moves) => {
    draftSet(at(A), 'first');
    press();
    expect(wordsArrive(at(realm), canAsk)).toBe(false);
    expect(wordsArrive(at(B), true)).toBe(moves);
    expect(draftGet(at(A))).toBe(moves ? '' : 'first');
  });
});
