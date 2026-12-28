// Save to Board: a window of a pair becomes a window of a saved Board (data.ts applyLocked runs the op on the latest stored Boards).
// Pure, but for the one write saveWindow asks for.
//
//   - The pair's own Board, once it has one: the window joins it. Else a new Board after the others, named after the chat, with the
//     chat and the window; nine Boards are the limit (BOARDS_FULL), eight tiles a Board's (BOARD_FULL), and a refusal changes nothing.
//   - The person's active Board stays the active one, and no other Board is touched.
//   - An address that Board shows already is not put there twice; a chat's tile the person took off the Board is not put back.
//   - "Saved" is said only for what the store answered durable (applyLocked's onEnd). Boards this page alone holds are 'unsaved', and
//     a write whose end nobody saw is 'unknown'. Both name the Board, so that the next try goes on with that one: two tries make one
//     Board. Where it stands in this page already, the next try writes it again.
//   - The mark on a window holds only while the Board shown now still has that address (onSaved).
import { activeBoard, addTile, cleanName, createBoard, isRefusal, NAME_MAX, onActive, setActiveBoard, type Rand, type RealmBoards, type Refusal, type Tile } from './model/boards';
import type { PairTarget } from './model/pair';
import { sameAddress } from './pairLinks';

export interface KeepAsk {
  /** The Board this pair's windows are saved on, or may be ('unsaved', 'unknown'); null: none yet. */
  readonly board: string | null;
  /** The chat as a tile (links.pure.ts convTile), or null when it has no address on this Hub. */
  readonly chat: Tile | null;
  readonly win: PairTarget;
  /** The new Board's name: the chat's title, cut to a Board name's length. */
  readonly name: string;
}

/** A chat's title as a Board name, or '' when it can't be one. */
export function boardNameOf(title: string | null | undefined): string {
  const words = (title ?? '').replace(/\s+/g, ' ').trim();
  if (words.length <= NAME_MAX) return cleanName(words) ?? '';
  // Whole characters only: a cut inside a pair of surrogates is no character.
  let cut = '';
  for (const ch of words) { if (cut.length + ch.length > NAME_MAX - 1) break; cut += ch; }
  return cleanName(`${cut.trimEnd()}…`) ?? '';
}

export interface Kept { readonly boards: RealmBoards; readonly board: string }

const shows = (b: RealmBoards['boards'][number], win: PairTarget): boolean => Object.values(b.tiles).some((t) => t !== null && sameAddress(t, win));

export function keepOnBoard(s: RealmBoards, ask: KeepAsk, rand: Rand, held: ReadonlySet<string>): Kept | Refusal {
  const old = ask.board === null ? undefined : s.boards.find((b) => b.id === ask.board);
  // A value of its own, so that it is written: what this page shows may never have reached the store.
  if (old && shows(old, ask.win)) return { boards: { ...s }, board: old.id };
  let next = old ? setActiveBoard(s, old.id) : createBoard(s, rand, ask.name);
  for (const tile of old || !ask.chat ? [ask.win.tile] : [ask.chat, ask.win.tile]) {
    if (isRefusal(next)) return next;
    next = onActive(next, (b, taken) => { const x = addTile(b, tile, rand, taken); return isRefusal(x) ? x : x.board; }, held);
  }
  if (isRefusal(next)) return next;
  return { boards: { ...next, active: s.active }, board: activeBoard(next).id };
}

export type SaveEnd =
  | { readonly k: 'saved'; readonly board: string; readonly name: string }
  | { readonly k: 'unsaved' | 'unknown'; readonly board: string }
  | { readonly k: 'refused'; readonly why: 'boards' | 'tiles' | 'no' };

/** The part of data.ts applyLocked used here. */
export type ApplyLocked = (
  op: (s: RealmBoards, rand: Rand, held: ReadonlySet<string>) => RealmBoards | Refusal, o: { readonly onEnd: (durable: boolean) => void },
) => Promise<{ readonly refused: string } | null>;

/** Saves the window, and says what is known of it when the write ends. Never throws. */
export async function saveWindow(apply: ApplyLocked, ask: KeepAsk): Promise<SaveEnd> {
  let durable = false;
  let last: Kept | null = null;
  let no: { readonly refused: string } | null;
  try {
    no = await apply((s, rand, held) => {
      last = null;
      const r = keepOnBoard(s, ask, rand, held);
      if (isRefusal(r)) return r;
      last = r;
      return r.boards;
    }, { onEnd: (d) => { durable = d; } });
  } catch { no = { refused: 'NOT_ADDED' }; }
  const made = last as Kept | null;
  if (made && durable) return { k: 'saved', board: made.board, name: made.boards.boards.find((b) => b.id === made.board)?.name ?? '' };
  if (made && no === null) return { k: 'unsaved', board: made.board };
  if (made && no?.refused === 'NOT_KNOWN') return { k: 'unknown', board: made.board };
  return { k: 'refused', why: no?.refused === 'BOARDS_FULL' ? 'boards' : no?.refused === 'BOARD_FULL' ? 'tiles' : 'no' };
}

/** The Board of these that has the window, or null: it was closed since, here or in another tab, or the window was taken off it. */
export function onSaved(s: RealmBoards, board: string, win: PairTarget): RealmBoards['boards'][number] | null {
  const b = s.boards.find((x) => x.id === board);
  return b && shows(b, win) ? b : null;
}
