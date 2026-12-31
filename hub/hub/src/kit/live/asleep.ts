// When a live view stops by itself: nobody can see it, or nobody was there for a while. A program in a frame of another address
// tells the page nothing of what is typed or clicked in it, so a frame that holds the focus counts as used, but not for ever.
import { useEffect, useRef, type RefObject } from 'react';

export type SleepWhy = 'sight' | 'tab' | 'idle';

/** Out of sight, or in a tab behind another one, for this long. Short looks elsewhere stop nothing. */
export const AWAY_MS = 30_000;
/** Nobody moved, typed or pressed anything for this long. */
export const IDLE_MS = 5 * 60_000;
/** The same while the view itself holds the focus: what is done in it cannot be seen from here. */
export const IDLE_INSIDE_MS = 30 * 60_000;
const LOOK_MS = 5_000;
const MOVES = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

export interface Seen { now: number; moved: number; focused: number | null; outSince: number | null; hiddenSince: number | null }

/** Why it stops now, or null: it goes on. `idles` false: a place opened to work or watch in it, which only sight and tab stop. */
export function sleepWhy({ now, moved, focused, outSince, hiddenSince }: Seen, idles = true): SleepWhy | null {
  if (hiddenSince !== null && now - hiddenSince >= AWAY_MS) return 'tab';
  if (outSince !== null && now - outSince >= AWAY_MS) return 'sight';
  if (!idles) return null;
  if (focused !== null) return now - Math.max(moved, focused) >= IDLE_INSIDE_MS ? 'idle' : null;
  return now - moved >= IDLE_MS ? 'idle' : null;
}

/** Calls `sleep` once when the running view in `box` should stop. */
export function useAsleep(on: boolean, box: RefObject<HTMLElement | null>, sleep: (why: SleepWhy) => void, idles = true) {
  const say = useRef(sleep);
  const may = useRef(idles);
  useEffect(() => { say.current = sleep; may.current = idles; });
  // A page that is kept while another one shows ends its effects: the view stops then too, unless the page is back in time.
  const left = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    clearTimeout(left.current);
    const node = box.current;
    if (!on || !node) return undefined;
    const seen: Seen = { now: 0, moved: Date.now(), focused: null, outSince: null, hiddenSince: document.visibilityState === 'hidden' ? Date.now() : null };
    const move = () => { seen.moved = Date.now(); };
    const tab = () => { seen.hiddenSince = document.visibilityState === 'hidden' ? Date.now() : null; };
    const look = () => {
      const inside = document.hasFocus() && document.activeElement?.tagName === 'IFRAME' && node.contains(document.activeElement);
      // Somebody who leaves the frame was there until now.
      if (!inside && seen.focused !== null) seen.moved = Date.now();
      seen.focused = inside ? seen.focused ?? Date.now() : null;
      seen.now = Date.now();
      const why = sleepWhy(seen, may.current);
      if (why) say.current(why);
    };
    for (const name of MOVES) window.addEventListener(name, move, { capture: true, passive: true });
    document.addEventListener('visibilitychange', tab);
    const watch = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((rows) => { const shown = rows.at(-1)?.isIntersecting; seen.outSince = shown ? null : seen.outSince ?? Date.now(); })
      : null;
    watch?.observe(node);
    const timer = setInterval(look, LOOK_MS);
    return () => {
      clearInterval(timer);
      watch?.disconnect();
      document.removeEventListener('visibilitychange', tab);
      for (const name of MOVES) window.removeEventListener(name, move, { capture: true });
      // A page that is only kept has its elements still; a view that was closed has none, and nothing is left to stop.
      left.current = setTimeout(() => { if (node.isConnected) say.current('sight'); }, AWAY_MS);
    };
  }, [on, box]);
}
