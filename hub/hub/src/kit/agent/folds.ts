// The folded blocks of one approval card, on the web and in the terminal: how many lines they keep out of sight together, and one call
// that opens them all. The card says the number at Allow once, and the first press on a choice that allows opens the blocks instead
// of allowing: what a press allows has been on the card before it. A block inside the card's FoldsContext reports itself while it is
// folded (LineFold.tsx, FoldedCode in Reply.tsx and Reply.term.tsx). One exception, foldCounts.
import { createContext, useCallback, useContext, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { InputPart } from './code';

/** Whether a folded part of a call is counted at Allow once: a command, a call told in words and a tool's input are. The text of a
 *  file and the changes to one are not: the file is named above them, their own row says how many lines are folded, and it opens them.
 *  A file that may run, or decide what runs, counts all the same (fileRuns.ts): the card asks for both. */
export const foldCounts = (x: InputPart): boolean => x.k === 'rich' || (x.k === 'code' && x.key !== 'content');
/** The key of a card's part: a new command or input starts folded again. */
export const foldKey = (x: InputPart, i: number): string => (x.k === 'rich' ? `${i}:${x.text}` : x.k === 'code' && foldCounts(x) ? `${i}:${x.src}` : `${i}`);

interface Fold { left: number; open: () => void }
/** A block's own report: its hidden lines and how to open it, null once it hides none. */
type Put = (id: string, fold: Fold | null) => void;

/** Around what the card asks to run. Outside it a folded block (a file's text, a reply) reports to nobody. */
export const FoldsContext = createContext<Put | null>(null);

export interface Folds {
  /** Lines of the card that are folded away now. */
  left: number;
  put: Put;
  /** Opens every folded block. */
  openAll: () => void;
}

/** One card's folded blocks. */
export function useFolds(): Folds {
  const all = useRef(new Map<string, Fold>());
  const [left, setLeft] = useState(0);
  const put = useCallback<Put>((id, fold) => {
    if (fold) all.current.set(id, fold);
    else all.current.delete(id);
    setLeft([...all.current.values()].reduce((n, f) => n + f.left, 0));
  }, []);
  const openAll = useCallback(() => {
    for (const f of [...all.current.values()]) f.open();
  }, []);
  return useMemo(() => ({ left, put, openAll }), [left, put, openAll]);
}

/** A block's report to its card: `left` lines are folded away now (0: none), `open` shows them. */
export function useFoldReport(left: number, open: () => void): void {
  const put = useContext(FoldsContext);
  const id = useId();
  const go = useRef(open);
  go.current = open;
  useLayoutEffect(() => {
    if (!put || left <= 0) return undefined;
    put(id, { left, open: () => go.current() });
    return () => put(id, null);
  }, [put, id, left]);
}
