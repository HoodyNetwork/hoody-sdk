import { useRef } from 'react';

/** Counts the changes of `x` by identity: part of a list's `read` where rows can leave because `x` changed (the rules, the
 *  rows built from them), so the row beside one that left is never given its focus. */
export function useTurn(x: unknown): number {
  const at = useRef({ x, n: 0 });
  if (at.current.x !== x) at.current = { x, n: at.current.n + 1 };
  return at.current.n;
}
