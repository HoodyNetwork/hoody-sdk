// "atlas is up to date" is said for a moment, then the box goes. The same moment in every place that shows a computer at work (ComputerWait):
// it begins when the first of them sees it, so a place that comes later does not say it again. Each restart for itself: another computer
// that is back later does not prolong it.
import { restartView, subscribeRestart } from '@core';
import { useCallback, useState, useSyncExternalStore } from 'react';

/** So long it stands. */
export const GOOD_END_MS = 2_600;

/** The last good end of each computer, and whether it was said for long enough. */
const ends = new Map<string, { readonly n: number; over: boolean }>();
const places = new Set<() => void>();

function saidLongEnough(id: string, n: number): boolean {
  const was = ends.get(id);
  if (was?.n === n) return was.over;
  const end = { n, over: false };
  ends.set(id, end);
  setTimeout(() => { end.over = true; for (const fn of places) fn(); }, GOOD_END_MS);
  return false;
}

function subscribe(fn: () => void): () => void {
  const off = subscribeRestart(fn);
  places.add(fn);
  return () => { off(); places.delete(fn); };
}

const isOver = (id: string): boolean => { const v = restartView(id); return v.at === 'ready' && saidLongEnough(id, v.n); };

/** Which of these computers are back and have said so for long enough, until their next restart. */
export function useGoodEnds(ids: readonly string[]): ReadonlySet<string> {
  const now = (): string => ids.filter(isOver).join();
  return new Set(useSyncExternalStore(subscribe, now, now).split(','));
}

/** For one computer, with a box that closes: `leaving` once it was said, `over` once the box told that it is gone. */
export function useGoodEnd(id: string): { leaving: boolean; over: boolean; onLeft: () => void } {
  const now = (): number | null => { const v = restartView(id); return v.at === 'ready' ? v.n : null; };
  const n = useSyncExternalStore(subscribe, now, now);
  const ended = useGoodEnds([id]).has(id);
  // Where it was over before this place came, there is no box to close.
  const [left, setLeft] = useState<number | null>(() => (isOver(id) ? now() : null));
  const onLeft = useCallback(() => setLeft(n), [n]);
  return { leaving: n !== null && ended, over: n !== null && left === n, onLeft };
}
