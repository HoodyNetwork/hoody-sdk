// The clock hooks update a timestamp only while a caller needs ticks: useNow a clock of its own (or one with others, `together`), useRunNow the one all running times share.
import { useEffect, useState, useSyncExternalStore } from 'react';

/**
 * The time now (epoch ms), moving every `ms` while `on`. Off, it sets no timer and gives the time at each render; turned on, it
 * shows the time at once, then ticks. A page that reads a running time (a countdown, an elapsed time) uses this and nothing of its own.
 * `together`: all that ask so with the same `ms` tick in one moment, by one timer, so many readers on a page cost one drawing.
 */
export function useNow(on = true, ms = 1000, together = false): number {
  const [now, setNow] = useState(() => Date.now());
  const [wasOn, setWasOn] = useState(on);
  // Turned on: the stored time is from the last tick (or the mount), so take the time now before the first frame is drawn.
  if (on !== wasOn) {
    setWasOn(on);
    if (on) setNow(Date.now());
  }
  useEffect(() => {
    if (!on) return undefined;
    setNow(Date.now());
    if (together) return join(ms, setNow);
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [on, ms, together]);
  return on ? now : Date.now();
}

/** The clocks of `together`, one for each period; each ends with its last reader. */
const clocks = new Map<number, { readers: Set<(now: number) => void>; id: ReturnType<typeof setInterval> }>();
function join(ms: number, tell: (now: number) => void): () => void {
  let clock = clocks.get(ms);
  if (!clock) {
    const readers = new Set<(now: number) => void>();
    clock = { readers, id: setInterval(() => { const at = Date.now(); for (const l of [...readers]) l(at); }, ms) };
    clocks.set(ms, clock);
  }
  const { readers, id } = clock;
  readers.add(tell);
  return () => {
    readers.delete(tell);
    if (readers.size === 0) { clearInterval(id); clocks.delete(ms); }
  };
}

// One clock for every running time on the page: two places that say the same time change in the same moment, never a second apart.
let shared = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const all = new Set<() => void>();
function follow(tell: () => void): () => void {
  all.add(tell);
  timer ??= setInterval(() => { shared = Date.now(); for (const l of [...all]) l(); }, 1000);
  return () => {
    all.delete(tell);
    if (all.size === 0) { clearInterval(timer); timer = undefined; }
  };
}
const still = () => () => {};
const read = () => shared;

/** The time now (epoch ms) by the shared clock, each second while `on`; off, the time of the last drawing. */
export function useRunNow(on: boolean): number {
  // No clock runs yet: its time is from long ago, so the first drawing sets it.
  if (timer === undefined) shared = Date.now();
  return useSyncExternalStore(on ? follow : still, read, read);
}
