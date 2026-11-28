// What a tile's Change program / Change session puts in its place. The picker's pick is whole: a whole-program pick
// (no view) opens the whole program, a Notes page or an extension pick brings its own view and parameters. Only a
// change of session (another session of the same program on the same computer) keeps the tile's view, with the
// parameters that view needs, and only when the pick names no view of its own (none, or only the program's start view
// the picker filled in: `how.startView`).
import { activeBoard, focusSlot, isProgramTile, isRefusal, onActive, pushRecent, setTile, type RealmBoards, type Refusal, type Tile } from '../model/boards';
import type { PickHow, PickerStep } from './Picker';

export function changedPick(old: Tile | null | undefined, picked: Tile, step: PickerStep, how?: PickHow): Tile {
  if (step !== 'session' || !isProgramTile(old) || !isProgramTile(picked)) return picked;
  const ownView = picked.view !== undefined && !how?.startView;
  if (old.program !== picked.program || old.computer !== picked.computer || !old.view || ownView || picked.params !== undefined) return picked;
  return { ...picked, view: old.view, ...(old.params ? { params: old.params } : {}) };
}

/** The same tile (by value: a stored copy is another object); an empty slot, null or absent, is one. */
export const sameTile = (a: Tile | null | undefined, b: Tile | null | undefined): boolean => (a ?? undefined) === (b ?? undefined) || (!!a && !!b && JSON.stringify(a) === JSON.stringify(b));

/** A Change still lands: the Board shown is the one it opened on and the slot still holds that tile. Checked on the
 *  state the edit applies to each time (a commit replays it on what another tab stored), not only on the one drawn. */
export const changeStillFor = (s: RealmBoards, slot: string, was: { board: string; tile: Tile | null | undefined }): boolean => {
  const b = activeBoard(s);
  return b.id === was.board && sameTile(b.tiles[slot], was.tile);
};

/** The edit a pick queues: `tile` into `slot` of the Board shown, the slot focused, a program tile added to Recent.
 *  `was` (a Change: the Board and the tile it opened on) is checked on every state the edit is applied to: the Board
 *  queues this very function and a commit runs it again on what another tab stored, so a slot another tab filled
 *  meanwhile keeps that tile and the state comes back unchanged. An Add passes no `was`. */
export const pickEdit = (slot: string, tile: Tile, rand: () => number, was?: { board: string; tile: Tile | null | undefined }) =>
  (st: RealmBoards, held?: ReadonlySet<string>): RealmBoards | Refusal => {
    if (was && !changeStillFor(st, slot, was)) return st;
    const r = onActive(st, (b, taken) => { const x = setTile(b, slot, tile, rand, { taken }); return isRefusal(x) ? x : focusSlot(x, slot); }, held);
    return isRefusal(r) || !isProgramTile(tile) ? r : pushRecent(r, tile);
  };
