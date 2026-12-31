// The Hub pages in a Board's tiles start one after the other, so the Board itself stands at once and stays quick meanwhile.
//
// Contract, in plain words:
//   - useTurn answers false until the tile's page may start. The active tile comes first, then the others as they stand; the
//     next one starts when the browser has a free moment, at the latest after WAIT_MS.
//   - A tile out of sight takes no turn: its page starts when it is first seen. One that has started keeps its turn.
//   - Hidden with its page (another page of the Hub is open), a tile gives its turn back and takes a new one when it returns.
import { useEffect, useRef, useState } from 'react';

const WAIT_MS = 400;

interface Waiter {
  first(): boolean;
  go(): void;
}

const line: Waiter[] = [];
let busy = false;

const later = (f: () => void): void => {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(f, { timeout: WAIT_MS });
  else setTimeout(f, 0);
};

function next(): void {
  if (busy || !line.length) return;
  const at = Math.max(0, line.findIndex((w) => w.first()));
  const [w] = line.splice(at, 1);
  busy = true;
  w!.go();
  later(() => {
    busy = false;
    next();
  });
}

function join(w: Waiter): () => void {
  line.push(w);
  // Every tile of the Board is in the line before the first one goes.
  setTimeout(next, 0);
  return () => {
    const at = line.indexOf(w);
    if (at >= 0) line.splice(at, 1);
  };
}

export function useTurn(first: boolean, out: boolean): boolean {
  const [on, setOn] = useState(false);
  const prefer = useRef(first);
  prefer.current = first;
  useEffect(() => (on || out ? undefined : join({ first: () => prefer.current, go: () => setOn(true) })), [on, out]);
  useEffect(() => () => setOn(false), []);
  return on;
}
