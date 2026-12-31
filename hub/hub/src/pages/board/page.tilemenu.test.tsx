// Vitest: a tile's menu opens short ("More" brings the swaps and the pages of its computer, in the open menu), the layout menu says
// once why a layout is off, an empty slot offers only tiles that are not on this Board, and a move with one place to go has it chosen.
// drawn: whether "More" keeps the menu open, and what the next opening shows, is only true of the menu as a person presses it
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { FIXTURE_REALM, fixtureWorld } from '@core';
import { cryptIdleForTests, writeSealedForTests } from '@core/cryptStore';
import { BOARDS_KEY, resetBoardsForTests } from './data';
import { resetFixtureSessions, setListDown } from './fixtures';
import { addTile, boardSlots, createBoard, freshRealm, isRefusal, onActive, splitAt, type Board, type RealmBoards, type Refusal, type TileRef } from './model/boards';
import { toStored } from './model/persist';
import page from './page';
import { MoveTileDialog } from './parts/MoveTileDialog';
import { makeT } from '@kit';
import S from './strings.en.json';

let n = 0;
const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
function must<T extends object>(x: T | Refusal): Exclude<T, Refusal> {
  if (isRefusal(x)) throw new Error('refused ' + x.refused);
  return x as Exclude<T, Refusal>;
}
const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const files = (session: number): TileRef => ({ project: atlas.project_id, computer: atlas.id, program: 'files', session });
const withTiles = (...tiles: TileRef[]): RealmBoards => {
  let s = freshRealm(rand);
  for (const t of tiles) s = must(onActive(s, (b) => { const r = addTile(b, t, rand); return isRefusal(r) ? r : r.board; }));
  return s;
};
async function open(s: RealmBoards) {
  await renderPage(page);
  await screen.findByRole('group', { name: 'Board tiles' });
  await act(async () => {
    await cryptIdleForTests();
    await writeSealedForTests(BOARDS_KEY, FIXTURE_REALM, toStored(s));
    // eslint-disable-next-line no-restricted-globals -- the storage event another tab's write raises names its area
    window.dispatchEvent(new StorageEvent('storage', { key: BOARDS_KEY, storageArea: localStorage }));
    await cryptIdleForTests();
  });
}
const names = () => screen.queryAllByRole('menuitem').map((m) => m.textContent ?? '');
const has = (start: string) => names().some((x) => x.startsWith(start));

beforeAll(async () => { await page.load(); }, 180_000);
beforeEach(() => {
  resetFixtureSessions();
  setListDown(false);
  resetBoardsForTests();
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 1280);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 800);
});
afterEach(() => { vi.restoreAllMocks(); });

describe('a tile\'s menu', () => {
  it('opens short, "More" shows the rest in the open menu, and the next opening is short again', async () => {
    const user = userEvent.setup();
    await open(withTiles(files(1), files(2)));
    const menu = async () => { await user.click((await screen.findAllByRole('button', { name: S['tile.menu'] }))[0]!); await screen.findByRole('menuitem', { name: /^Close tile/ }); };
    await menu();
    expect(has('Swap with')).toBe(false);
    expect(has(S['tile.openLogs'])).toBe(false);
    await user.click(screen.getByRole('menuitem', { name: S['tile.more'] }));
    await waitFor(() => expect(has('Swap with files-2')).toBe(true));
    expect(has(S['tile.openLogs'])).toBe(true);
    expect(has(S['tile.more'])).toBe(false);
    expect(names().at(-1)).toContain(S['tile.close']);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(names()).toHaveLength(0));
    await menu();
    expect(has(S['tile.more'])).toBe(true);
    expect(has('Swap with')).toBe(false);
  });
});

describe('the sessions of a program', () => {
  it('"On this Board" stands without a mark before it', async () => {
    const user = userEvent.setup();
    await open(withTiles(files(1)));
    await user.click(await screen.findByRole('button', { name: S['tile.menu'] }));
    await user.click(await screen.findByRole('menuitem', { name: new RegExp('^' + S['tile.changeSession']) }));
    expect((await screen.findByText(S['picker.onBoard'])).closest('[data-unsigned]')).not.toBeNull();
  });
});

describe('the layout menu', () => {
  it('says once why the smaller layouts are off', async () => {
    const user = userEvent.setup();
    await open(withTiles(files(1), files(2), files(3)));
    await screen.findByTitle('files-3 on atlas');
    await user.click(screen.getByRole('button', { name: S.layout }));
    expect(await screen.findAllByText('This Board has 3 tiles. Close some to use a smaller layout.')).toHaveLength(1);
  });
});

describe('an empty slot', () => {
  it('offers the tiles used last that are not on this Board', async () => {
    const s = must(onActive(withTiles(files(1)), (b) => { const r = splitAt(b, boardSlots(b)[0]!, 'right', rand); return isRefusal(r) ? r : r.board; }));
    await open({ ...s, recents: [files(1), files(2)] });
    const recent = await screen.findByRole('group', { name: S['empty.recent'] });
    expect(within(recent).getAllByRole('button').map((b) => b.textContent)).toEqual(['files-2 · atlas']);
  });
});

describe('Move to Board', () => {
  const dialog = (boards: readonly Board[]) => {
    const moved = vi.fn();
    render(<MoveTileDialog capture={{ tid: 't1', fromBoardId: boards[0]!.id, name: 'files-1' }} boards={boards} labelOf={(b) => b.name || 'Main'} t={makeT<Record<string, string>>(S)} onClose={() => undefined} onMove={moved} />);
    return moved;
  };
  it('one Board: a new Board is the one place, and it is chosen', async () => {
    const moved = dialog(freshRealm(rand).boards);
    await userEvent.setup().click(screen.getByRole('button', { name: S['move.confirm'] }));
    expect(moved).toHaveBeenCalledWith(expect.anything(), { kind: 'new', name: 'files-1' });
  });
  it('another Board that is full: a new Board is the one free place, and it is chosen', async () => {
    const s = must(createBoard(freshRealm(rand), rand, 'Other'));
    const [from, other] = s.boards as unknown as [Board, Board];
    let full = other;
    for (let k = 1; k <= 8; k++) { const r = addTile(full, files(k), rand); if (isRefusal(r)) throw new Error('refused ' + r.refused); full = r.board; }
    const moved = dialog([from, full]);
    await userEvent.setup().click(screen.getByRole('button', { name: S['move.confirm'] }));
    expect(moved).toHaveBeenCalledWith(expect.anything(), { kind: 'new', name: 'files-1' });
  });
  it('more places: nothing is chosen for the person', () => {
    dialog(must(createBoard(freshRealm(rand), rand, 'Other')).boards);
    expect(screen.getByRole('button', { name: S['move.confirm'] })).toBeDisabled();
  });
});
