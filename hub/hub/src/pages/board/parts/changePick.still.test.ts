// Vitest: a Change lands only on the Board and tile it opened on, checked on the state the edit applies to. A commit
// replays the edit on what another tab stored: a slot another tab filled with another tile meanwhile keeps that tile.
import { describe, expect, it } from 'vitest';
import { activeBoard, addTile, createBoard, freshRealm, isRefusal, onActive, setActiveBoard, setTile, type Board, type RealmBoards, type Refusal, type Tile, type TileRef } from '../model/boards';
import { changeStillFor, pickEdit } from './changePick';

let n = 0;
const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
function must<T extends object>(x: T | Refusal): Exclude<T, Refusal> {
  if (isRefusal(x)) throw new Error('refused ' + x.refused);
  return x as Exclude<T, Refusal>;
}
const term: TileRef = { project: 'p1', computer: 'c1', program: 'terminal', session: 1 };
const files: TileRef = { project: 'p1', computer: 'c1', program: 'files', session: 1, view: 'root' };
const notes: TileRef = { project: 'p1', computer: 'c1', program: 'notes', session: 1 };

function opened(): { s: RealmBoards; slot: string; was: { board: string; tile: Tile | null | undefined } } {
  let slot = '';
  const s = must(onActive(freshRealm(rand), (b): Board | Refusal => { const r = addTile(b, term, rand); if (isRefusal(r)) return r; slot = r.slot; return r.board; }));
  // The dialog keeps the tile as the Board holds it (with its tile id).
  return { s, slot, was: { board: s.active, tile: activeBoard(s).tiles[slot] } };
}

describe('changeStillFor', () => {
  it('holds while the Board and the slot are as the dialog opened on them, a stored copy included', () => {
    const { s, slot, was } = opened();
    expect(changeStillFor(s, slot, was)).toBe(true);
    expect(changeStillFor(JSON.parse(JSON.stringify(s)) as RealmBoards, slot, was)).toBe(true);
  });
  it('fails once another tab put another tile in that slot: the replayed edit changes nothing', () => {
    const { s, slot, was } = opened();
    const other = must(onActive(s, (b) => setTile(b, slot, files, rand)));
    expect(activeBoard(other).tiles[slot]).toMatchObject({ program: 'files' });
    expect(changeStillFor(other, slot, was)).toBe(false);
  });
  it('the edit the Board queues (pickEdit) leaves another tab\'s tile alone when a commit replays it there', () => {
    const { s, slot, was } = opened();
    const other = must(onActive(s, (b) => setTile(b, slot, files, rand)));
    const op = pickEdit(slot, notes, rand, was);
    // Replayed on what the other tab stored (a parsed copy too): nothing changes, the very state comes back.
    expect(op(other)).toBe(other);
    const stored = JSON.parse(JSON.stringify(other)) as RealmBoards;
    expect(op(stored)).toBe(stored);
    // On the state the dialog opened on: the tile changes, is focused, and joins Recent.
    const done = must(op(s));
    expect(activeBoard(done).tiles[slot]).toMatchObject({ program: 'notes' });
    expect(activeBoard(done).active).toBe(slot);
    expect(done.recents[0]).toMatchObject({ program: 'notes' });
    // An Add passes no `was`: it is not a Change of one tile, and sets the slot.
    expect(activeBoard(must(pickEdit(slot, notes, rand)(other))).tiles[slot]).toMatchObject({ program: 'notes' });
  });
  it('fails on another Board shown, or a slot emptied', () => {
    const { s, slot, was } = opened();
    const two = must(createBoard(s, rand, 'Second'));
    expect(changeStillFor(two, slot, was)).toBe(false);
    expect(changeStillFor(must(setActiveBoard(two, s.active)), slot, was)).toBe(true);
    const emptied = { ...s, boards: s.boards.map((b) => (b.id === s.active ? { ...b, tiles: { ...b.tiles, [slot]: null } } : b)) } as RealmBoards;
    expect(changeStillFor(emptied, slot, was)).toBe(false);
  });
});
