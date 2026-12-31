// Which Board shows an opened app, and where a press on an app leads: for the menu's area Apps and the shelf.
import { links as boardLinks } from '../board/links';
import type { Board, RealmBoards, Tile } from '../board/model/boards';
import type { Placement } from './launch/placement';

const shows = (t: Tile | null, computer: string, p: Placement): boolean => !!t && 'computer' in t && t.computer === computer
  && (p.kind === 'port' ? 'port' in t && t.port === p.port : 'program' in t && t.program === p.kind && t.session === p.session);

/** The Boards, the one shown last first, then the others in their order. A single one that holds nothing yet is none. */
export function boardsInOrder(state: RealmBoards | null): readonly Board[] {
  if (!state || (state.boards.length < 2 && !state.boards.some((b) => Object.values(b.tiles).some(Boolean)))) return [];
  return [...state.boards].sort((a, b) => Number(b.id === state.active) - Number(a.id === state.active));
}
/** The Board an opened app stands on, and its tile's slot there. */
export function placeOnBoard(boards: readonly Board[], computer: string, p: Placement | undefined): { board: Board; slot: string } | undefined {
  if (!p) return undefined;
  for (const board of boards) for (const [slot, t] of Object.entries(board.tiles)) if (shows(t, computer, p)) return { board, slot };
  return undefined;
}

/** A press on an app: its tile on the Board it stands on, or the Board shown last with the app put on it. `app`: `run:<key>` for one
 *  opened app (never another copy of it), else its key on the shelf, which is opened first. */
export const appOnBoard = (boards: readonly Board[], computer: string, app: string, p: Placement | undefined): string => {
  const at = placeOnBoard(boards, computer, p);
  return at ? boardLinks.boardTile(at.board.id, at.slot) : boardLinks.app(computer, app);
};
