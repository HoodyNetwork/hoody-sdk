// Vitest: the Board's Waiting control, mounted. A Bot tile whose approval waits (core useBotsAwaitingDecision) while it is
// out of sight (off the page on screen, behind the one tile shown, behind a maximised tile, below the window, under the
// Ask dock) is named by the control in the chips row; Show brings it on screen and into view and decides nothing. Show
// never moves focus: focus stays where the person left it (nothing in the tile, never the Board surface). The tile says
// what waits and opens the Bot in Bots (pages/bots tile.tsx WaitingLine, drawn here as its stand-in). Its chip carries
// "waiting for you"; one polite line says it once. Nothing out of sight, or nothing waiting: no control.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { FIXTURE_REALM, fixtureWorld } from '@core';
import type * as Core from '@core';
import { cryptIdleForTests, cryptWritesSettled, storedForTests, writeSealedForTests } from '@core/cryptStore';
import type * as Kit from '@kit';
import { dropAskDraft, openAskDock, resetAskForTests, setAskForFixtures } from '@kit/ask';
import { BOARDS_KEY, resetBoardsForTests } from './data';
import { addTile, boardSlots, focusSlot, freshRealm, isRefusal, onActive, toggleMax, type Board, type BotTile, type RealmBoards, type Refusal, type Tile, type TileRef } from './model/boards';
import { toStored } from './model/persist';
import page from './page';
import { holdList, resetFixtureSessions, setListDown } from './fixtures';
import strings from './strings.en.json';

// What core's Bot lists say waits, by Bot key; and each press of the tile's Open in Bots (`opened`).
// `push` hands the Board a new answer, as a poll would.
const state = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const st = {
    waiting: new Set<string>(),
    gates: new Map<string, string>(),
    opened: 0,
    lineLate: false,
    // The tile's Bot view still loads (its loading placeholder, as the Bots tile draws it: data-skeleton).
    loading: false,
    listeners,
    push(waiting: Set<string>, gates: Map<string, string>) { st.waiting = waiting; st.gates = gates; for (const l of listeners) l(); },
  };
  return st;
});
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  const { useSyncExternalStore } = await import('react');
  let last: { w: unknown; g: unknown; v: { keys: ReadonlySet<string>; known: ReadonlySet<string>; gates: ReadonlyMap<string, string> } } | null = null;
  const get = () => {
    // As core: every waiting Bot has its gate (a test that names none gets 'g:0').
    if (!last || last.w !== state.waiting || last.g !== state.gates) last = { w: state.waiting, g: state.gates, v: { keys: state.waiting, known: new Set<string>(), gates: new Map([...state.waiting].map((k) => [k, state.gates.get(k) ?? 'g:0'] as const)) } };
    return last.v;
  };
  const sub = (l: () => void) => { state.listeners.add(l); return () => { state.listeners.delete(l); }; };
  return { ...core, useBotsAwaitingDecision: () => useSyncExternalStore(sub, get) };
});
// The Bots page's tile view: a waiting Bot draws its waiting line as the real one marks it (data-gate-wrap: the words and
// Open in Bots, no decision control); with `lineLate` set it draws none until a push clears it (its read on its way).
vi.mock('@kit', async (orig) => {
  const kit = await orig<typeof Kit>();
  const { useSyncExternalStore } = await import('react');
  const sub = (l: () => void) => { state.listeners.add(l); return () => { state.listeners.delete(l); }; };
  const View = ({ target }: { target: string }) => {
    const loading = useSyncExternalStore(sub, () => state.loading);
    const line = useSyncExternalStore(sub, () => state.waiting.has(target) && !state.lineLate);
    return loading ? (
      <div data-skeleton="">loading {target}</div>
    ) : line ? (
      <div data-gate-wrap="">
        <span>Waiting for you on atlas</span>
        <button type="button" onClick={() => { state.opened++; }}>Open in Bots</button>
      </div>
    ) : (
      <p>bot view {target}</p>
    );
  };
  return { ...kit, useContributions: () => ({ ...kit.useContributions(), tileViews: [{ pageId: 'bots', id: 'bot', title: 'Bot', Component: View, href: '/bots' }] }) };
});

const S = strings as Record<string, string>;
const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const bot = (id: string): BotTile => ({ project: atlas.project_id, computer: atlas.id, realm: FIXTURE_REALM, bot: id });
const keyOf = (id: string) => `${atlas.id}~${FIXTURE_REALM}~${id}`;
const term = (session: number): TileRef => ({ project: atlas.project_id, computer: atlas.id, program: 'terminal', session });
let n = 0;
const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
function withTiles(tiles: Tile[], f: (b: Board) => Board | Refusal = (b) => b): RealmBoards {
  let s = freshRealm(rand);
  for (const t of tiles) {
    const next = onActive(s, (b): Board | Refusal => { const r = addTile(b, t, rand); return isRefusal(r) ? r : r.board; });
    if (isRefusal(next)) throw new Error('refused ' + next.refused);
    s = next;
  }
  const last = onActive(s, f);
  if (isRefusal(last)) throw new Error('refused ' + last.refused);
  return last;
}
const first = (b: Board) => focusSlot(b, boardSlots(b)[0] as string);
async function open(s: RealmBoards) {
  const r = await renderPage(page);
  await screen.findByRole('group', { name: S.tiles });
  await act(async () => {
    await cryptIdleForTests();
    await writeSealedForTests(BOARDS_KEY, FIXTURE_REALM, toStored(s));
    // eslint-disable-next-line no-restricted-globals -- the storage event another tab's write raises names its area
    window.dispatchEvent(new StorageEvent('storage', { key: BOARDS_KEY, storageArea: localStorage }));
    await cryptIdleForTests();
  });
  await screen.findByTitle('terminal-1 on atlas');
  return r;
}
const control = () => document.querySelector<HTMLElement>('[data-board-waiting]');
/** The control's Show, named for the tile it shows next. */
const show = (name: string) => screen.getByRole('button', { name: S['waiting.showName']!.replace('{{name}}', name) });
const tileOf = (name: string) => screen.getAllByRole('group', { hidden: true }).find((g) => (g.getAttribute('aria-label') ?? '').startsWith(name + ' ·'))!;
const inert = (el: Element) => !!el.closest('[inert]');
const chips = () => within(screen.getByRole('toolbar', { name: S.chips }));
const area = () => screen.getByRole('group', { name: S.tiles });
/** Show moved focus nowhere: nothing in the waiting tile has it, nor the Board surface. */
function focusUntouched(name: string): void {
  const a = document.activeElement;
  expect(a !== null && tileOf(name).contains(a)).toBe(false);
  expect(a).not.toBe(area());
}
/** Records what was scrolled into view (jsdom draws nothing: scrollIntoView is recorded, not done). */
function watchScrolls(): { into: Element[]; restore: () => void } {
  const into: Element[] = [];
  const had = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value(this: HTMLElement) { into.push(this); } });
  return {
    into,
    restore: () => {
      if (had) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', had);
      else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
    },
  };
}
const openInBots = (name: string) => within(tileOf(name)).getByRole('button', { name: 'Open in Bots' });

let size = { w: 1350, h: 900 };
beforeAll(async () => { await page.load(); }, 180_000);
beforeEach(() => {
  resetFixtureSessions();
  setListDown(false);
  holdList.wait = null;
  resetBoardsForTests();
  state.waiting = new Set();
  state.gates = new Map();
  state.opened = 0;
  state.lineLate = false;
  state.loading = false;
  size = { w: 1350, h: 900 };
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => size.w);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => size.h);
});
afterEach(() => { vi.restoreAllMocks(); });

describe('a waiting Bot tile out of sight is named, and Show brings it on screen', () => {
  it('off the page on screen: the control names it, its chip says so, Show brings its page; focus is not moved', async () => {
    const user = userEvent.setup();
    state.waiting = new Set([keyOf('gatekeeper')]);
    size = { w: 1350, h: 300 }; // too short for a 2 x 2 page: pages of 2
    await open(withTiles([term(1), term(2), bot('gatekeeper'), term(3)], first));
    await waitFor(() => expect(control()).not.toBeNull());
    expect(inert(tileOf('gatekeeper'))).toBe(true);
    expect(control()!.textContent).toContain(S['waiting.one']!.replace('{{name}}', 'gatekeeper'));
    expect(chips().getByRole('button', { name: S['chip.waiting']!.replace('{{label}}', 'gatekeeper · atlas') })).toBeInTheDocument();
    expect(chips().getByRole('button', { name: /^terminal-1 · atlas$/ })).toBeInTheDocument();
    await user.click(show('gatekeeper'));
    await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
    // The tile says what waits and offers Open in Bots; Show pressed nothing in it and put focus nowhere.
    expect(openInBots('gatekeeper')).toBeInTheDocument();
    await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
    focusUntouched('gatekeeper');
    expect(state.opened).toBe(0);
    // On screen now: the control goes.
    await waitFor(() => expect(control()).toBeNull());
  });

  it('one tile at a time (456 px): the control names the waiting tile behind the one shown; Show shows it', async () => {
    const user = userEvent.setup();
    state.waiting = new Set([keyOf('gatekeeper')]);
    size = { w: 456, h: 900 };
    await open(withTiles([term(1), bot('gatekeeper')], first));
    await waitFor(() => expect(control()).not.toBeNull());
    expect(inert(tileOf('gatekeeper'))).toBe(true);
    // Show carries the mark itself: a narrow Board draws no words beside it (board.module.css).
    expect(show('gatekeeper').querySelector('[data-needs-mark]')).not.toBeNull();
    await user.click(show('gatekeeper'));
    await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
    expect(inert(tileOf('terminal-1'))).toBe(true);
    expect(state.opened).toBe(0);
  });

  it('behind a maximised tile: the chips row comes with the control; Show moves the maximise to the waiting tile', async () => {
    const user = userEvent.setup();
    state.waiting = new Set([keyOf('gatekeeper')]);
    await open(withTiles([term(1), term(2), bot('gatekeeper')], (b) => toggleMax(b, boardSlots(b)[0] as string)));
    await waitFor(() => expect(control()).not.toBeNull());
    expect(screen.getByRole('toolbar', { name: S.chips })).toBeInTheDocument();
    await user.click(show('gatekeeper'));
    await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
    // Maximised in its place, as the arrows move a maximise: the others hidden, and with nothing waiting out of sight
    // the chips row goes.
    expect(inert(tileOf('terminal-1'))).toBe(true);
    await waitFor(() => expect(screen.queryByRole('toolbar', { name: S.chips })).toBeNull());
    expect(state.opened).toBe(0);
  });

  it('behind a maximised tile: picking the waiting chip shows it (the maximise moves to it)', async () => {
    const user = userEvent.setup();
    state.waiting = new Set([keyOf('gatekeeper')]);
    await open(withTiles([term(1), term(2), bot('gatekeeper')], (b) => toggleMax(b, boardSlots(b)[0] as string)));
    await waitFor(() => expect(control()).not.toBeNull());
    await user.click(chips().getByRole('button', { name: S['chip.waiting']!.replace('{{label}}', 'gatekeeper · atlas') }));
    await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
    expect(inert(tileOf('terminal-1'))).toBe(true);
    expect(state.opened).toBe(0);
  });

  it('by keyboard alone: Enter on Show brings the tile on screen; focus stays where it was (Show, the only thing moved is the tile)', async () => {
    const user = userEvent.setup();
    state.waiting = new Set([keyOf('gatekeeper'), keyOf('second')]);
    size = { w: 456, h: 900 };
    await open(withTiles([term(1), bot('gatekeeper'), bot('second')], first));
    await waitFor(() => expect(control()).not.toBeNull());
    const pressed = show('gatekeeper');
    pressed.focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
    await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
    // Another tile still waits out of sight: the control stays, and so does focus, on Show.
    expect(control()).not.toBeNull();
    expect(document.activeElement).toBe(pressed);
    focusUntouched('gatekeeper');
    expect(state.opened).toBe(0);
  });

  it('two waiting out of sight: the count, and Show reaches each in turn', async () => {
    const user = userEvent.setup();
    state.waiting = new Set([keyOf('gatekeeper'), keyOf('second')]);
    size = { w: 456, h: 900 };
    await open(withTiles([term(1), bot('gatekeeper'), bot('second')], first));
    await waitFor(() => expect(control()?.textContent).toContain(S['waiting.many_other']!.replace('{{count}}', '2')));
    await user.click(show('gatekeeper'));
    await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
    await waitFor(() => expect(control()?.textContent).toContain(S['waiting.one']!.replace('{{name}}', 'second')));
    await user.click(show('second'));
    await waitFor(() => expect(inert(tileOf('second'))).toBe(false));
    expect(state.opened).toBe(0);
  });

  it('says once, politely, that a waiting tile is out of sight', async () => {
    state.waiting = new Set([keyOf('gatekeeper')]);
    size = { w: 456, h: 900 };
    await open(withTiles([term(1), bot('gatekeeper')], first));
    await waitFor(() => expect(control()).not.toBeNull());
    await waitFor(() => expect(screen.getByText(S['waiting.said']!.replace('{{name}}', 'gatekeeper'))).toBeInTheDocument());
    expect(screen.getByText(S['waiting.said']!.replace('{{name}}', 'gatekeeper')).closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
  });

  it('the same Bot asked again with nothing said in between: the same words are announced again (a new node)', async () => {
    const said = S['waiting.said']!.replace('{{name}}', 'gatekeeper');
    state.waiting = new Set([keyOf('gatekeeper')]);
    state.gates = new Map([[keyOf('gatekeeper'), 'g:1']]);
    size = { w: 456, h: 900 };
    await open(withTiles([term(1), bot('gatekeeper')], first));
    await waitFor(() => expect(screen.getByText(said)).toBeInTheDocument());
    const region = screen.getByText(said).closest('[aria-live]')!;
    const changes: MutationRecord[] = [];
    const watch = new MutationObserver((r) => { changes.push(...r); });
    watch.observe(region, { childList: true, subtree: true, characterData: true });
    // Decided and asked again before any other line: generation 2, the same words.
    act(() => { state.push(new Set(state.waiting), new Map([[keyOf('gatekeeper'), 'g:2']])); });
    await waitFor(() => expect(changes.some((c) => c.type === 'childList' && c.addedNodes.length > 0)).toBe(true));
    watch.disconnect();
    expect(region.textContent).toBe(said);
  });

  it('says each gate once: the same gate out of sight again says nothing; the gate asked again is said again', async () => {
    const user = userEvent.setup();
    const said = S['waiting.said']!.replace('{{name}}', 'gatekeeper');
    state.waiting = new Set([keyOf('gatekeeper')]);
    state.gates = new Map([[keyOf('gatekeeper'), 'g:1']]);
    size = { w: 456, h: 900 };
    await open(withTiles([term(1), bot('gatekeeper')], first));
    await waitFor(() => expect(screen.getByText(said)).toBeInTheDocument());
    // On screen, then out of sight again behind terminal-1: the same gate, so the Board's own line stays.
    await user.click(show('gatekeeper'));
    await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
    await user.click(chips().getByRole('button', { name: /^terminal-1 · atlas$/ }));
    await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(true));
    await waitFor(() => expect(control()).not.toBeNull());
    expect(screen.queryByText(said)).toBeNull();
    // A poll with the same answer says nothing either.
    act(() => { state.push(new Set(state.waiting), new Map(state.gates)); });
    expect(screen.queryByText(said)).toBeNull();
    // The gate asked again (a new generation): said again.
    act(() => { state.push(new Set(state.waiting), new Map([[keyOf('gatekeeper'), 'g:2']])); });
    await waitFor(() => expect(screen.getByText(said)).toBeInTheDocument());
  });

  it('gates that arrive together out of sight are said in one line', async () => {
    size = { w: 456, h: 900 };
    await open(withTiles([term(1), bot('gatekeeper'), bot('second')], first));
    act(() => {
      state.push(new Set([keyOf('gatekeeper'), keyOf('second')]), new Map([[keyOf('gatekeeper'), 'g:1'], [keyOf('second'), 's:1']]));
    });
    await waitFor(() => expect(screen.getByText(S['waiting.saidMany_other']!.replace('{{count}}', '2'))).toBeInTheDocument());
  });

  it('a waiting tile that arrives while the person is in another tile is named; focus stays where it is', async () => {
    size = { w: 456, h: 900 };
    await open(withTiles([term(1), bot('gatekeeper')], first));
    expect(control()).toBeNull();
    const here = chips().getByRole('button', { name: /^terminal-1 · atlas$/ });
    here.focus();
    act(() => { state.push(new Set([keyOf('gatekeeper')]), new Map([[keyOf('gatekeeper'), 'g:1']])); });
    await waitFor(() => expect(control()?.textContent).toContain(S['waiting.one']!.replace('{{name}}', 'gatekeeper')));
    expect(inert(tileOf('gatekeeper'))).toBe(true);
    expect(document.activeElement).toBe(here);
    expect(state.opened).toBe(0);
  });

  it('Show waits for a waiting line drawn late, then brings it into view; focus stays where it was', async () => {
    const user = userEvent.setup();
    const seen = watchScrolls();
    try {
      state.waiting = new Set([keyOf('gatekeeper'), keyOf('second')]);
      state.lineLate = true;
      size = { w: 456, h: 900 };
      await open(withTiles([term(1), bot('gatekeeper'), bot('second')], first));
      await waitFor(() => expect(control()).not.toBeNull());
      const pressed = show('gatekeeper');
      await user.click(pressed);
      await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
      // The tile itself first; its line is not drawn yet.
      await waitFor(() => expect(seen.into).toContain(tileOf('gatekeeper')));
      act(() => { state.lineLate = false; state.push(state.waiting, state.gates); });
      // No layout here, so Open in Bots has no box: the line that holds it is what is brought into view (measuredIn).
      await waitFor(() => expect(seen.into).toContain(openInBots('gatekeeper').closest('[data-gate-wrap]')));
      expect(document.activeElement).toBe(pressed);
      focusUntouched('gatekeeper');
      expect(state.opened).toBe(0);
    } finally {
      seen.restore();
    }
  });

  it('Show stops when another tile becomes the active one (an arrow) before the line is drawn: nothing scrolled, focus stays', async () => {
    const user = userEvent.setup();
    state.waiting = new Set([keyOf('gatekeeper')]);
    state.lineLate = true;
    size = { w: 1350, h: 300 }; // pages of 2: gatekeeper shares the second page with terminal-3
    await open(withTiles([term(1), term(2), bot('gatekeeper'), term(3)], first));
    await waitFor(() => expect(control()).not.toBeNull());
    await user.click(show('gatekeeper'));
    await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
    // An arrow on the Board (focus stays on it) makes terminal-3 the active tile.
    act(() => { area().focus(); });
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(chips().getByRole('button', { name: /terminal-3 · atlas/ }).getAttribute('aria-current')).toBe('true'));
    const seen = watchScrolls();
    try {
      act(() => { state.lineLate = false; state.push(state.waiting, state.gates); });
      await waitFor(() => expect(document.querySelector('[data-gate-wrap]')).not.toBeNull());
      await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
      expect(seen.into).toEqual([]);
      expect(document.activeElement).toBe(area());
      expect(state.opened).toBe(0);
    } finally {
      seen.restore();
    }
  });
});

describe('a chip picked or its menu opened shows its tile', () => {
  it('behind a maximised tile: the chip menu (right click) moves the maximise to its tile, then opens its menu', async () => {
    state.waiting = new Set([keyOf('gatekeeper')]);
    await open(withTiles([term(1), term(2), bot('gatekeeper')], (b) => toggleMax(b, boardSlots(b)[0] as string)));
    await waitFor(() => expect(control()).not.toBeNull());
    const chip = chips().getByRole('button', { name: S['chip.waiting']!.replace('{{label}}', 'gatekeeper · atlas') });
    fireEvent.contextMenu(chip);
    // The tile menu opens (a modal menu: the page behind it is hidden while it is open)...
    await waitFor(() => expect(screen.getByRole('menu')).toBeInTheDocument());
    // ...for the tile now shown: closed again, gatekeeper is the maximised tile and terminal-1 is behind it.
    await userEvent.setup().keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
    expect(inert(tileOf('terminal-1'))).toBe(true);
    expect(state.opened).toBe(0);
  });

  it('one tile at a time with a stored maximise: a chip only makes its tile active; the wide Board keeps its maximise', async () => {
    const user = userEvent.setup();
    size = { w: 456, h: 900 };
    const s0 = withTiles([term(1), term(2), bot('gatekeeper')], (b) => toggleMax(b, boardSlots(b)[0] as string));
    const maxed = s0.boards[0]!.max;
    expect(maxed).toBe(boardSlots(s0.boards[0]!)[0]);
    await open(s0);
    await user.click(chips().getByRole('button', { name: /^gatekeeper · atlas$/ }));
    await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
    // The Board as stored (what a wide window draws): gatekeeper active, terminal-1 still the maximised tile.
    await act(async () => { await cryptWritesSettled(); await cryptIdleForTests(); });
    await waitFor(async () => {
      const stored = (await storedForTests(BOARDS_KEY, FIXTURE_REALM)) as { boards: { active: string; max: string | null; tiles: Record<string, unknown> }[] };
      const b = stored.boards[0]!;
      expect(b.active).not.toBe(maxed);
      expect(b.max).toBe(maxed);
    });
  });
});

describe('a waiting line drawn but out of view (Scroll mode, or scrolled inside its tile)', () => {
  it('a line below the window: named by the control; Show brings it into view and moves no focus', async () => {
    const user = userEvent.setup();
    const seen = watchScrolls();
    const realRect = HTMLElement.prototype.getBoundingClientRect;
    const below = { on: true };
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (below.on && (this.hasAttribute('data-gate-wrap') || this.closest('[data-gate-wrap]'))) return DOMRect.fromRect({ x: 0, y: window.innerHeight + 400, width: 400, height: 40 });
      return realRect.call(this);
    });
    try {
      state.waiting = new Set([keyOf('gatekeeper')]);
      await open(withTiles([term(1), term(2), bot('gatekeeper')], first));
      // Every tile on the page (none inert), yet the line is out of view.
      await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
      await waitFor(() => expect(control()?.textContent).toContain(S['waiting.one']!.replace('{{name}}', 'gatekeeper')));
      const pressed = show('gatekeeper');
      await user.click(pressed);
      await waitFor(() => expect(seen.into).toContain(openInBots('gatekeeper')));
      expect(document.activeElement).toBe(pressed);
      focusUntouched('gatekeeper');
      expect(state.opened).toBe(0);
      // Scrolled into view (a scroll event, as the browser raises): the control goes.
      below.on = false;
      act(() => { document.dispatchEvent(new Event('scroll')); });
      await waitFor(() => expect(control()).toBeNull(), { timeout: 2000 });
    } finally {
      seen.restore();
    }
  });
});

describe('the control stays visible and hittable', () => {
  it('with the phone keyboard open: the chips row stays while a tile waits out of sight, and only then', async () => {
    const vv = Object.assign(new EventTarget(), { height: 900 });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    try {
      state.waiting = new Set([keyOf('gatekeeper')]);
      size = { w: 456, h: 900 };
      await open(withTiles([term(1), bot('gatekeeper')], first));
      await waitFor(() => expect(control()).not.toBeNull());
      act(() => { vv.height = 300; vv.dispatchEvent(new Event('resize')); });
      const row = () => screen.getByRole('toolbar', { name: S.chips }).parentElement!;
      await waitFor(() => expect(row().closest('[class*="keyboardOpen"]')).not.toBeNull());
      // board.module.css hides the row under an open keyboard unless it carries data-waiting.
      expect(row().hasAttribute('data-waiting')).toBe(true);
      act(() => { state.push(new Set(), new Map()); });
      await waitFor(() => expect(control()).toBeNull());
      expect(row().hasAttribute('data-waiting')).toBe(false);
    } finally {
      Reflect.deleteProperty(window, 'visualViewport');
    }
  });

  it('beside an Ask dock drawn over the page: the row ends where the dock begins', async () => {
    const dock = document.createElement('div');
    dock.setAttribute('data-hub-dock', '');
    document.body.append(dock);
    const realRect = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this === dock) return DOMRect.fromRect({ x: 1000, y: 0, width: 360, height: 900 });
      if (this.querySelector(':scope > [role="toolbar"]')) return DOMRect.fromRect({ x: 0, y: 856, width: 1280, height: 44 });
      return realRect.call(this);
    });
    try {
      state.waiting = new Set([keyOf('gatekeeper')]);
      size = { w: 456, h: 900 };
      await open(withTiles([term(1), bot('gatekeeper')], first));
      const row = () => screen.getByRole('toolbar', { name: S.chips }).parentElement!;
      await waitFor(() => expect(row().style.getPropertyValue('--board-dock-cover')).toBe('280px'), { timeout: 3000 });
      // Gone, or a sheet over the whole row: no room left (measured again on the next layout change, never by a timer).
      dock.remove();
      act(() => { window.dispatchEvent(new Event('resize')); });
      await waitFor(() => expect(row().style.getPropertyValue('--board-dock-cover')).toBe(''), { timeout: 3000 });
    } finally {
      dock.remove();
    }
  });

  it('with the phone keyboard open over the row: the row is drawn above the keyboard (inside the visual viewport)', async () => {
    const vv = Object.assign(new EventTarget(), { height: 900, offsetTop: 0, width: 456, offsetLeft: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    const realRect = HTMLElement.prototype.getBoundingClientRect;
    // The row's own box: at the foot of the 900 px window, drawn raised by the lift it has (a relative offset).
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.querySelector(':scope > [role="toolbar"]')) {
        const lift = parseFloat(this.style.getPropertyValue('--board-keyboard-lift')) || 0;
        return DOMRect.fromRect({ x: 0, y: 856 - lift, width: 456, height: 44 });
      }
      return realRect.call(this);
    });
    try {
      state.waiting = new Set([keyOf('gatekeeper')]);
      size = { w: 456, h: 900 };
      await open(withTiles([term(1), bot('gatekeeper')], first));
      await waitFor(() => expect(control()).not.toBeNull());
      const row = () => screen.getByRole('toolbar', { name: S.chips }).parentElement!;
      expect(row().style.getPropertyValue('--board-keyboard-lift')).toBe('');
      // The keyboard opens: only the visual viewport shrinks (to 300 px): the row's bottom must be at or above 300.
      act(() => { vv.height = 300; vv.dispatchEvent(new Event('resize')); });
      await waitFor(() => expect(row().style.getPropertyValue('--board-keyboard-lift')).toBe('600px'));
      // Drawn above the keyboard, and stable (measuring again keeps the same lift).
      expect(row().getBoundingClientRect().bottom).toBeLessThanOrEqual(300);
      window.dispatchEvent(new Event('resize'));
      await new Promise((r) => setTimeout(r, 50));
      expect(row().style.getPropertyValue('--board-keyboard-lift')).toBe('600px');
      // Measured again it stays (the lift it is drawn with is counted), and it goes when the keyboard closes.
      act(() => { window.dispatchEvent(new Event('resize')); });
      await new Promise((r) => setTimeout(r, 50));
      expect(row().style.getPropertyValue('--board-keyboard-lift')).toBe('600px');
      act(() => { vv.height = 900; vv.dispatchEvent(new Event('resize')); });
      await waitFor(() => expect(row().style.getPropertyValue('--board-keyboard-lift')).toBe(''));
    } finally {
      Reflect.deleteProperty(window, 'visualViewport');
    }
  });

  // An Ask dock drawn over the page (768-1279) and the waiting line's Open in Bots under it.
  function dockOverLine(o: { moves?: boolean } = {}): { dock: HTMLElement; done: () => void; scrolled: { on: boolean } } {
    const dock = document.createElement('div');
    dock.setAttribute('data-hub-dock', '');
    document.body.append(dock);
    const scrolled = { on: false };
    const realRect = HTMLElement.prototype.getBoundingClientRect;
    const below = window.innerHeight + 50;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this === dock) return o.moves ? DOMRect.fromRect({ x: 640, y: 56, width: 360, height: window.innerHeight - 56 }) : DOMRect.fromRect({ x: 440, y: 56, width: 560, height: 700 });
      if (o.moves) {
        // Before it scrolls: below the dock's foot (the dock ends at the window's foot). Scrolled into view: under it.
        if (this.hasAttribute('data-gate-wrap')) return DOMRect.fromRect({ x: 560, y: scrolled.on ? 160 : below - 50, width: 400, height: 80 });
        if (this.closest('[data-gate-wrap]')) return DOMRect.fromRect({ x: 574, y: scrolled.on ? 210 : below, width: 120, height: 32 });
      } else {
        if (this.hasAttribute('data-gate-wrap')) return DOMRect.fromRect({ x: 560, y: 200, width: 400, height: 80 });
        if (this.closest('[data-gate-wrap]')) return DOMRect.fromRect({ x: 580, y: 220, width: 120, height: 32 });
      }
      return realRect.call(this);
    });
    const had = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value(this: HTMLElement) { if (this.closest('[data-gate-wrap]')) scrolled.on = true; } });
    return {
      dock,
      scrolled,
      done: () => {
        if (had) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', had);
        else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
        dock.remove();
        resetAskForTests();
        setAskForFixtures(false);
      },
    };
  }

  it('a line under the Ask dock drawn over the page is out of view: named; Show closes the dock (draft kept) and moves no focus', async () => {
    const user = userEvent.setup();
    setAskForFixtures(true);
    openAskDock();
    const d = dockOverLine();
    try {
      state.waiting = new Set([keyOf('gatekeeper')]);
      await open(withTiles([term(1), term(2), bot('gatekeeper')], first));
      // Every tile on the page (none inert), yet its line is under the dock.
      await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
      await waitFor(() => expect(control()?.textContent).toContain(S['waiting.one']!.replace('{{name}}', 'gatekeeper')));
      const pressed = show('gatekeeper');
      await user.click(pressed);
      await waitFor(() => expect(screen.getByText(S['waiting.dockClosed']!.replace('{{name}}', 'gatekeeper'))).toBeInTheDocument());
      focusUntouched('gatekeeper');
      expect(state.opened).toBe(0);
    } finally {
      d.done();
    }
  });

  it("a line below its tile's fold that comes under the dock once scrolled into view: Show closes the dock", async () => {
    const user = userEvent.setup();
    setAskForFixtures(true);
    openAskDock();
    const d = dockOverLine({ moves: true });
    try {
      state.waiting = new Set([keyOf('gatekeeper')]);
      await open(withTiles([term(1), term(2), bot('gatekeeper')], first));
      await waitFor(() => expect(control()?.textContent).toContain(S['waiting.one']!.replace('{{name}}', 'gatekeeper')));
      await user.click(show('gatekeeper'));
      await waitFor(() => expect(screen.getByText(S['waiting.dockClosed']!.replace('{{name}}', 'gatekeeper'))).toBeInTheDocument());
      expect(d.scrolled.on).toBe(true);
      focusUntouched('gatekeeper');
      expect(state.opened).toBe(0);
    } finally {
      d.done();
    }
  });

  it('a dock holding a start it has not taken yet is left open (closing it would drop the start)', async () => {
    const user = userEvent.setup();
    setAskForFixtures(true);
    openAskDock({ text: 'check this', start: true });
    const d = dockOverLine();
    try {
      state.waiting = new Set([keyOf('gatekeeper')]);
      await open(withTiles([term(1), term(2), bot('gatekeeper')], first));
      await waitFor(() => expect(control()?.textContent).toContain(S['waiting.one']!.replace('{{name}}', 'gatekeeper')));
      await user.click(show('gatekeeper'));
      await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
      await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
      expect(screen.queryByText(S['waiting.dockClosed']!.replace('{{name}}', 'gatekeeper'))).toBeNull();
      focusUntouched('gatekeeper');
      expect(state.opened).toBe(0);
    } finally {
      d.done();
    }
  });

  // The dock as it is when the line comes, not as it was at the press: Show waits for the line (its Bot read still on its
  // way), and the dock changes during that wait.
  for (const change of ['a start handed to the dock while Show waits: the dock stays open and keeps it', 'the start taken while Show waits: the dock over the line is closed'] as const) {
    it(change, async () => {
      const handed = change.startsWith('a start handed');
      const onStart = vi.fn();
      setAskForFixtures(true);
      openAskDock(handed ? undefined : { text: 'check this', start: true, onStart });
      const d = dockOverLine();
      try {
        state.waiting = new Set([keyOf('gatekeeper')]);
        await open(withTiles([term(1), term(2), bot('gatekeeper')], first));
        await waitFor(() => expect(control()?.textContent).toContain(S['waiting.one']!.replace('{{name}}', 'gatekeeper')));
        // Show pressed, and the line's read goes out again at once (it is drawn again only later), before Show's first frame.
        act(() => {
          fireEvent.click(show('gatekeeper'));
          state.lineLate = true;
          state.push(state.waiting, state.gates);
        });
        await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
        act(() => {
          if (handed) openAskDock({ text: 'check this', start: true, onStart });
          else dropAskDraft();
        });
        await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
        act(() => { state.lineLate = false; state.push(state.waiting, state.gates); });
        await waitFor(() => expect(document.querySelector('[data-gate-wrap]')).not.toBeNull());
        await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
        const closed = screen.queryByText(S['waiting.dockClosed']!.replace('{{name}}', 'gatekeeper'));
        if (handed) {
          expect(closed).toBeNull();
          expect(onStart).not.toHaveBeenCalledWith('notSent');
        } else expect(closed).not.toBeNull();
        expect(state.opened).toBe(0);
      } finally {
        d.done();
      }
    });
  }

  it('with the phone keyboard open and nothing waiting: the row is not raised over the tile', async () => {
    const vv = Object.assign(new EventTarget(), { height: 900, offsetTop: 0, width: 456, offsetLeft: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    const realRect = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.querySelector(':scope > [role="toolbar"]')) {
        const lift = parseFloat(this.style.getPropertyValue('--board-keyboard-lift')) || 0;
        return DOMRect.fromRect({ x: 0, y: 856 - lift, width: 456, height: 44 });
      }
      return realRect.call(this);
    });
    try {
      size = { w: 456, h: 900 };
      await open(withTiles([term(1), bot('gatekeeper')], first));
      const row = () => screen.getByRole('toolbar', { name: S.chips }).parentElement!;
      await waitFor(() => expect(row()).toBeInTheDocument());
      act(() => { vv.height = 300; vv.dispatchEvent(new Event('resize')); });
      await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
      act(() => { window.dispatchEvent(new Event('resize')); });
      await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
      expect(row().style.getPropertyValue('--board-keyboard-lift')).toBe('');
      // A tile starts waiting out of sight: now the row (with the control) is raised above the keyboard.
      act(() => { state.push(new Set([keyOf('gatekeeper')]), new Map()); });
      await waitFor(() => expect(row().style.getPropertyValue('--board-keyboard-lift')).toBe('600px'));
    } finally {
      Reflect.deleteProperty(window, 'visualViewport');
    }
  });
});

describe('Scroll mode and one tile at a time', () => {
  it('Scroll mode: the row stays while a waiting tile is drawn, also with its line in view (a scroll never toggles it)', async () => {
    state.waiting = new Set([keyOf('gatekeeper')]);
    await open(withTiles([term(1), term(2), bot('gatekeeper')], (b) => ({ ...first(b), mode: 'scroll' as const })));
    await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
    // Its line in view: no control, but the row is there.
    await waitFor(() => expect(screen.queryByRole('toolbar', { name: S.chips })).not.toBeNull());
    expect(control()).toBeNull();
    // Nothing waits any more: the row goes.
    act(() => { state.push(new Set(), new Map()); });
    await waitFor(() => expect(screen.queryByRole('toolbar', { name: S.chips })).toBeNull());
  });

  it('one tile at a time with a stored maximise: Show only makes the waiting tile active; the wide Board keeps its maximise', async () => {
    const user = userEvent.setup();
    state.waiting = new Set([keyOf('gatekeeper')]);
    size = { w: 456, h: 900 };
    const s0 = withTiles([term(1), term(2), bot('gatekeeper')], (b) => toggleMax(b, boardSlots(b)[0] as string));
    const maxed = s0.boards[0]!.max;
    await open(s0);
    await waitFor(() => expect(control()).not.toBeNull());
    await user.click(show('gatekeeper'));
    await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
    await act(async () => { await cryptWritesSettled(); await cryptIdleForTests(); });
    await waitFor(async () => {
      const stored = (await storedForTests(BOARDS_KEY, FIXTURE_REALM)) as { boards: { active: string; max: string | null }[] };
      const b = stored.boards[0]!;
      expect(b.active).not.toBe(maxed);
      expect(b.max).toBe(maxed);
    });
    expect(state.opened).toBe(0);
  });
});

describe('no control when nothing waits out of sight', () => {
  it('every tile on screen: no control and no chips row, even with a tile waiting', async () => {
    state.waiting = new Set([keyOf('gatekeeper')]);
    await open(withTiles([term(1), term(2), bot('gatekeeper')], first));
    await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(false));
    expect(control()).toBeNull();
    expect(screen.queryByRole('toolbar', { name: S.chips })).toBeNull();
  });

  it('tiles out of sight, none waiting: chips without a mark and no control', async () => {
    size = { w: 456, h: 900 };
    await open(withTiles([term(1), bot('gatekeeper')], first));
    await waitFor(() => expect(screen.getByRole('toolbar', { name: S.chips })).toBeInTheDocument());
    expect(control()).toBeNull();
    expect(chips().queryByRole('button', { name: /waiting for you/ })).toBeNull();
  });

  it('a maximised tile with nothing waiting behind it keeps its chips row off', async () => {
    await open(withTiles([term(1), term(2), bot('gatekeeper')], (b) => toggleMax(b, boardSlots(b)[0] as string)));
    await waitFor(() => expect(inert(tileOf('gatekeeper'))).toBe(true));
    expect(screen.queryByRole('toolbar', { name: S.chips })).toBeNull();
    expect(control()).toBeNull();
  });
});
