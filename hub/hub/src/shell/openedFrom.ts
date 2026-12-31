// A computer's program shown alone (/board/open/<computer>/<program>-<n>) is a page of the Board, but the menu stays where the
// person pressed: under the computer, or under Home > Board for a tile opened from there. The address does not say which, so the
// last step is remembered; without one (a reload, a link) the program belongs to its computer.
import { useSyncExternalStore } from 'react';

const OPEN = /^\/board\/open\/([^/]+)\/([a-z]+)/;
export interface OpenedProgram {
  /** The computer's short address name, "atlas.00a1". */
  readonly handle: string;
  /** "terminal", "display", "port", "script". */
  readonly program: string;
}
export function openedProgram(path: string): OpenedProgram | null {
  const found = OPEN.exec(path);
  if (!found) return null;
  try {
    return { handle: decodeURIComponent(found[1] ?? ''), program: found[2] ?? '' };
  } catch {
    return null;
  }
}

let seen = '';
let board = false;
let asked: 'board' | 'computers' | null = null;
const heard = new Set<() => void>();

/** Pure in what it returns for a path already seen, so every reader of one page gets the same answer. */
export function fromBoard(path: string): boolean {
  if (path === seen) return board;
  board = OPEN.test(path) && (asked ? asked === 'board' : seen === '/board' || (OPEN.test(seen) && board));
  asked = null;
  seen = path;
  return board;
}
/** A press in the menu's panel of this area. */
export function pressedIn(area: string): void {
  asked = area === 'board' || area === 'computers' ? area : null;
  if (!asked || !OPEN.test(seen)) return;
  board = asked === 'board';
  for (const fn of heard) fn();
}
const listen = (fn: () => void) => {
  heard.add(fn);
  return () => { heard.delete(fn); };
};

/** The program that stands under its computer in the menu now, or null. */
export function useComputerProgram(path: string): OpenedProgram | null {
  const onBoard = useSyncExternalStore(listen, () => fromBoard(path), () => false);
  return onBoard ? null : openedProgram(path);
}
