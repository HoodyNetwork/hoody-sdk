// Vitest: one press counts once. A key held down adds, splits or closes one tile, never one per repeat; a double-click on
// New Board makes one Board and one on Add to Board adds one tile; the next press on purpose, a moment later, counts.
// The moment runs on this test's own clock, so a slow machine changes nothing.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, configure, fireEvent, renderPage, screen, waitFor } from '@app/testing';
import { FIXTURE_REALM, fixtureWorld } from '@core';
import { cryptIdleForTests, storedForTests, writeSealedForTests } from '@core/cryptStore';
import type { PageShortcut } from '@kit';
import { GATE_ARM, withGateArm } from '@kit/agent/gateArm';
import { BOARDS_KEY, resetBoardsForTests } from './data';
import { resetFixtureSessions, setListDown } from './fixtures';
import { addTile, boardSlots, filledCount, freshRealm, isRefusal, onActive, type Board, type RealmBoards, type Refusal, type TileRef } from './model/boards';
import { parseRealmBoards, toStored } from './model/persist';
import page from './page';

configure({ asyncUtilTimeout: 15000 });
vi.setConfig({ testTimeout: 60_000 });

let keys: readonly PageShortcut[] = [];
vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown> & { usePageShortcuts: (k: readonly PageShortcut[]) => void }>();
  return { ...kit, showToast: () => 'toast-1', usePageShortcuts: (k: readonly PageShortcut[]) => { keys = k; kit.usePageShortcuts(k); } };
});

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
let n = 0;
const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
function threeTerminals(): RealmBoards {
  let s = freshRealm(rand);
  for (const session of [1, 2, 3]) {
    const tile: TileRef = { project: atlas.project_id, computer: atlas.id, program: 'terminal', session };
    const next = onActive(s, (b): Board | Refusal => { const r = addTile(b, tile, rand); return isRefusal(r) ? r : r.board; });
    if (isRefusal(next)) throw new Error('refused');
    s = next;
  }
  return s;
}
async function openBoard() {
  await renderPage(page);
  await screen.findByRole('tab', { name: /Main/ });
  await act(async () => {
    await cryptIdleForTests();
    await writeSealedForTests(BOARDS_KEY, FIXTURE_REALM, toStored(threeTerminals()));
    // eslint-disable-next-line no-restricted-globals -- the storage event another tab's write raises names its area
    window.dispatchEvent(new StorageEvent('storage', { key: BOARDS_KEY, storageArea: localStorage }));
    await cryptIdleForTests();
  });
  await screen.findByTitle('terminal-3 on atlas');
}
const stored = async () => { const doc = await storedForTests(BOARDS_KEY, FIXTURE_REALM); return doc ? parseRealmBoards(doc).state.boards : []; };
const tilesOf = (b: Board | undefined) => (b ? filledCount(b) : 0);
const slotsOf = (b: Board | undefined) => (b ? boardSlots(b).length : 0);
/** The key goes down and is held: the browser repeats it by itself. */
const hold = (key: string) => {
  fireEvent.keyDown(document.body, { key });
  for (let i = 0; i < 3; i++) fireEvent.keyDown(document.body, { key, repeat: true });
  fireEvent.keyUp(document.body, { key });
};

let now = 1_000_000;
let armBack = () => {};
beforeEach(() => {
  resetFixtureSessions();
  setListDown(false);
  resetBoardsForTests();
  armBack = withGateArm(600, () => now);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 1280);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 800);
});
afterEach(() => { armBack(); vi.restoreAllMocks(); });

describe('Board: a key held down counts once', () => {
  it('x closes one tile', async () => {
    await openBoard();
    hold('x');
    await waitFor(async () => expect(tilesOf((await stored())[0])).toBe(2));
    expect(document.querySelectorAll('iframe')).toHaveLength(2);
  });

  it.each(['s', 'v'])('%s splits once', async (key) => {
    await openBoard();
    const before = slotsOf((await stored())[0]);
    hold(key);
    await waitFor(async () => expect(slotsOf((await stored())[0])).toBeGreaterThan(before));
    expect(slotsOf((await stored())[0])).toBe(before + 1);
  });

  it('n, which opens the picker, is one of them', async () => {
    await openBoard();
    expect(keys.filter((k) => k.once && !k.mods).map((k) => k.key).sort()).toEqual(['n', 's', 'v', 'x']);
  });

  it('a adds the program once', async () => {
    await renderPage(page, { path: `/board/open/${atlas.name}.${atlas.id.slice(-4)}/terminal-2` });
    await screen.findByTitle('terminal-2 on atlas');
    hold('a');
    await waitFor(async () => expect(tilesOf((await stored())[0])).toBeGreaterThan(0));
    expect(tilesOf((await stored())[0])).toBe(1);
  });
});

describe('Board: a double-click counts once', () => {
  it('New Board makes one Board, also when the second press comes after it; a moment later the next press makes another', async () => {
    await renderPage(page);
    await screen.findByRole('tab', { name: /Main/ });
    // With one Board it is a row of the + beside the title; from two Boards on the + itself.
    fireEvent.click(screen.getByRole('button', { name: 'Add a tile or a Board' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /^New Board/ }));
    const press = () => fireEvent.click(screen.getByRole('button', { name: 'New Board' }));
    await screen.findByRole('tab', { name: /Board 2/ });
    // The second press of a double-click lands on the + that came in the menu's place.
    press();
    await act(cryptIdleForTests);
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    // Two presses on the + itself, the second while the first is still making its Board.
    now += GATE_ARM.ms;
    press();
    press();
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));
    await act(cryptIdleForTests);
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    now += GATE_ARM.ms;
    press();
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(4));
  });

  it('Add to Board adds one tile; a moment later the same program can be added again', async () => {
    await renderPage(page, { path: `/board/open/${atlas.name}.${atlas.id.slice(-4)}/terminal-2` });
    await screen.findByTitle('terminal-2 on atlas');
    const press = () => fireEvent.click(screen.getByRole('button', { name: /Add to Main/ }));
    press();
    press();
    await waitFor(async () => expect(tilesOf((await stored())[0])).toBeGreaterThan(0));
    expect(tilesOf((await stored())[0])).toBe(1);
    now += GATE_ARM.ms;
    await waitFor(async () => { press(); await act(cryptIdleForTests); expect(tilesOf((await stored())[0])).toBe(2); });
  });
});
