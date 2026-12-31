// Marked lines of the Logs list: which ones they are, and the text they go to an agent as. A press marks or unmarks one line;
// with Shift every line from the last pressed one up to this one is marked. Lines are known by their key, so a mark stays
// on its line while new ones come in above it.
import { useCallback, useMemo, useState } from 'react';

/** What was marked before the last press (`base`), the lines the last press marked (`run`), and the line it began at (`anchor`).
 *  The run is kept line by line: one that comes in between later was not pressed, so it is not marked. */
export interface MarkState { base: ReadonlySet<string>; run: ReadonlySet<string>; anchor: string | null }

const NONE: ReadonlySet<string> = new Set();
export const NO_MARKS: MarkState = { base: NONE, run: NONE, anchor: null };

/** The keys that are marked, of the lines that are in the list. */
export function markedKeys(m: MarkState, keys: readonly string[]): ReadonlySet<string> {
  return new Set(keys.filter((k) => m.base.has(k) || m.run.has(k)));
}

/** One line is pressed: it is marked, or no longer. */
export function toggleMark(m: MarkState, k: string): MarkState {
  const base = new Set([...m.base, ...m.run]);
  return { base, run: base.delete(k) ? NONE : new Set([k]), anchor: k };
}

/** Every line from the last pressed one (`from` when there is none in the list) up to `k` is marked, instead of the run before. */
export function extendMark(m: MarkState, keys: readonly string[], k: string, from: string = k): MarkState {
  const stands = m.anchor !== null && keys.includes(m.anchor);
  const anchor = stands ? m.anchor! : from;
  const a = keys.indexOf(anchor), b = keys.indexOf(k);
  return { base: stands ? m.base : new Set([...m.base, ...m.run]), run: new Set(a < 0 ? [k] : keys.slice(Math.min(a, b), Math.max(a, b) + 1)), anchor };
}

/** How many characters of lines go into a message: it takes 4,000, and the question around them needs its own. */
export const LINES_MAX = 3000;

/** The newest lines that fit (`lines` has the oldest first), and how many older ones do not. One line that is too long alone is cut. */
export function linesThatFit(lines: readonly string[], max: number = LINES_MAX): { lines: string[]; left: number } {
  let i = lines.length;
  let size = 0;
  while (i > 0 && size + lines[i - 1]!.length + 1 <= max) size += lines[--i]!.length + 1;
  if (i === lines.length && i > 0) return { lines: [[...lines[i - 1]!.slice(0, max)].slice(0, -1).join('') + '…'], left: i - 1 };
  return { lines: lines.slice(i), left: i };
}

export interface Marks {
  /** Lines are being marked: a press marks instead of opening. */
  on: boolean;
  keys: ReadonlySet<string>;
  start: () => void;
  stop: () => void;
  toggle: (k: string) => void;
  extend: (k: string, from?: string) => void;
}

/** The marks of the list whose lines have these keys, in the order they stand. */
export function useMarks(keys: readonly string[]): Marks {
  const [m, setM] = useState<MarkState | null>(null);
  const start = useCallback(() => setM((was) => was ?? NO_MARKS), []);
  const stop = useCallback(() => setM(null), []);
  const toggle = useCallback((k: string) => setM((was) => toggleMark(was ?? NO_MARKS, k)), []);
  const extend = useCallback((k: string, from?: string) => setM((was) => extendMark(was ?? NO_MARKS, keys, k, from)), [keys]);
  return useMemo(() => ({ on: m !== null, keys: markedKeys(m ?? NO_MARKS, keys), start, stop, toggle, extend }), [m, keys, start, stop, toggle, extend]);
}
