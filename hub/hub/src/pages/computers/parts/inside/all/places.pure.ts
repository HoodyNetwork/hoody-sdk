// Where the cards of one group stand and where its free place goes. A running computer has a tall card, one that is off a short
// one: in a group with both, a tall card takes two half rows, so two short things stand beside it and nothing is left empty.
import { bucket } from '../../../logic';
import type { Computer } from '../../../types';

/** One that runs has a tall card. By its state alone, so a change under way moves nothing: the card carries it (`data-tall`) and the
 *  stylesheet reads it there. */
export const isTall = (c: Computer): boolean => bucket(c.status) === 'running' && !c.server_expired;

export interface Spot {
  /** No cell is left beside the cards: the free place takes a line of its own under them. */
  low: boolean;
  /** Its cells, from 1. */
  row: number;
  column: number;
  rows: number;
  columns: number;
}

/** Tall and short ones side by side: only then a tall one counts double. */
export const isMixed = (tall: readonly boolean[], across: number): boolean => across > 1 && tall.some(Boolean) && tall.some((x) => !x);

/** How many stand side by side: a line is always full, so few cards share it with the free place. With tall and short ones the
 *  place stands under a short one instead. */
export function acrossOf(tall: readonly boolean[], fits: number, most: number, place: boolean): number {
  const n = tall.length;
  const mixed = isMixed(tall, Math.min(fits, n));
  return Math.max(1, Math.min(fits, most, n + (place && !mixed ? 1 : 0)));
}

/** The same order the browser fills the grid in (row dense), then the first hole, as wide and as high as it is. */
export function spotOf(tall: readonly boolean[], across: number): Spot & { half: number } {
  const mixed = isMixed(tall, across);
  const taken: boolean[][] = [];
  const at = (r: number, c: number) => taken[r]?.[c] === true;
  for (const t of tall) {
    const h = mixed && t ? 2 : 1;
    for (let r = 0, done = false; !done; r += 1) {
      for (let c = 0; c < across && !done; c += 1) {
        if (at(r, c) || (h === 2 && at(r + 1, c))) continue;
        for (let k = 0; k < h; k += 1) (taken[r + k] ??= [])[c] = true;
        done = true;
      }
    }
  }
  const half = taken.length;
  for (let r = 0; r < half; r += 1) {
    for (let c = 0; c < across; c += 1) {
      if (at(r, c)) continue;
      let columns = 1;
      while (c + columns < across && !at(r, c + columns)) columns += 1;
      let rows = 1;
      while (r + rows < half && Array.from({ length: columns }, (_, i) => at(r + rows, c + i)).every((x) => !x)) rows += 1;
      return { low: false, row: r + 1, column: c + 1, rows, columns, half };
    }
  }
  return { low: tall.length > 0, row: half + 1, column: 1, rows: 1, columns: across, half };
}
