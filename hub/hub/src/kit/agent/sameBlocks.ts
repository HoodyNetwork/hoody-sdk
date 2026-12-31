// sameBlocks: what did not change is not drawn again. A source tells the whole chat anew with every word, in new objects; in a long chat
// drawing them all takes longer than a frame, several times. A block that says what it said before stays the same object, and a block
// drawn with the same things is left as it stands. What a block reads from its source as it is drawn (may this be pressed now?) is told
// to those parts by themselves (SourceNow in SessionView). Pure.
import type { ConvBlock } from './source';

/** The same plain data. Anything else (a function, a class's object) only when it is the very same. */
export function alike(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => alike(x, b[i]));
  if (Object.getPrototypeOf(a) !== Object.prototype || Object.getPrototypeOf(b) !== Object.prototype) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length
    && keys.every((k) => Object.hasOwn(b, k) && alike((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

export type Kept = ReadonlyMap<string, ConvBlock>;

/** A reply without its turn's number: the source takes all the numbers away while a turn runs, and only the replies' menus go by them. */
const plain = (b: ConvBlock): ConvBlock => {
  if (b.k !== 'reply' || b.turn === undefined) return b;
  const { turn: _, ...rest } = b;
  return rest;
};

/** `turns` with each block that is as it was in `was` as that very object, and what to keep for the next time. `numbers`: each reply's
 *  turn, by the reply's key; the replies themselves come without it. */
export function sameBlocks(was: Kept, turns: readonly (readonly ConvBlock[])[]): { turns: ConvBlock[][]; kept: Kept; numbers: Record<string, number> } {
  const kept = new Map<string, ConvBlock>();
  const numbers: Record<string, number> = {};
  const out = turns.map((turn) => turn.map((of) => {
    if (of.k === 'reply' && of.turn !== undefined) numbers[of.key] = of.turn;
    const b = plain(of);
    const old = was.get(b.key);
    const one = old && alike(old, b) ? old : b;
    kept.set(b.key, one);
    return one;
  }));
  return { turns: out, kept, numbers };
}

const sameList = (a: unknown, b: unknown): boolean => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

/** Drawn with the same things: a list of the same objects is the same list. A block that reads its source as it is drawn is never that. */
export function sameDrawn<P extends { b: ConvBlock }>(a: P, b: P): boolean {
  if (b.b.k === 'line' || b.b.k === 'review') return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  return [...keys].every((k) => Object.is(x[k], y[k]) || sameList(x[k], y[k]));
}
