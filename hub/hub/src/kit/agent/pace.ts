// pace: words that come in bursts are shown at an even pace. The model sends several words at once, then nothing for a moment; drawn
// as they come the reply jerks. Here the text runs a little behind what has arrived, faster the more is waiting, and always ends on a
// whole word. A finished reply is never held back long: its rest is shown within a few frames. A text that was complete when it was first
// drawn is drawn whole.
import { hostEnv } from '@core';
import { useEffect, useReducer, useRef } from 'react';

/** The text is drawn at most this often: every step reads the last paragraph's markdown again. */
export const STEP_MS = 32;
/** A very long reply takes longer to read again, so it is drawn less often: at 200,000 characters about four times a second. */
export const stepFor = (length: number): number => STEP_MS + Math.floor(length / 1000);
/** What waits is shown in about this time while more is coming, and in this time once the reply has ended. */
const FLOW_MS = 420, END_MS = 160;
/** At least so many characters a step: a slow model's few words are not stretched further. */
const LEAST = 3;
/** How far a word's end is looked for: a script without spaces, or one long address, goes on by characters. */
const WORD = 24;

/** The length to draw next. Pure. `done`: nothing more comes. */
export function nextLength(text: string, shown: number, ms: number, done: boolean): number {
  const waits = text.length - shown;
  if (waits <= 0) return text.length;
  const to = shown + Math.max(LEAST, Math.ceil(waits * Math.min(1, ms / (done ? END_MS : FLOW_MS))));
  if (to >= text.length) return text.length;
  for (let i = to; i < Math.min(text.length, to + WORD); i += 1) if (/\s/.test(text[i] as string)) return i;
  // Never between the two halves of one character.
  const c = text.charCodeAt(to);
  return c >= 0xdc00 && c <= 0xdfff ? to + 1 : to;
}

// A terminal has no frames to pace by, and asking for them throws there: its words stand as they come.
const paced = (): boolean => hostEnv().browserPage === true && typeof requestAnimationFrame === 'function' && typeof matchMedia === 'function' && document.visibilityState === 'visible'
  && !matchMedia('(prefers-reduced-motion: reduce)').matches && !document.documentElement.hasAttribute('data-hx-perf');

/** What to draw of `text` now, and whether that is all of it. `live`: it is being written. `fresh`: it began while the person looked on
 *  (else what stands there at first is shown at once). */
export function usePaced(text: string, live: boolean, fresh: boolean): { text: string; whole: boolean } {
  const [, draw] = useReducer((n: number) => n + 1, 0);
  const shown = useRef<{ text: string; n: number } | null>(null);
  shown.current ??= { text, n: live && fresh && paced() ? nextLength(text, 0, STEP_MS, false) : text.length };
  const at = shown.current;
  // Only a text that goes on from what is drawn is paced; another one (the answer was replaced) stands at once.
  if (at.text !== text) {
    const on = text.startsWith(at.text.slice(0, at.n));
    shown.current = { text, n: on && paced() ? at.n : text.length };
  }
  const n = shown.current.n;
  const behind = n < text.length;
  const want = useRef({ text, live });
  useEffect(() => { want.current = { text, live }; });
  useEffect(() => {
    if (!behind) return undefined;
    let last = performance.now(), id = 0;
    const step = (now: number) => {
      const cur = shown.current;
      if (!cur) return;
      const { text: all, live: more } = want.current;
      if (now - last >= stepFor(all.length) - 4) {
        shown.current = { text: all, n: paced() ? nextLength(all, cur.n, now - last, !more) : all.length };
        last = now;
        draw();
      }
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    // A page that goes out of sight gets no frames: it shows everything.
    const hidden = () => { if (document.visibilityState !== 'visible') { shown.current = { text: want.current.text, n: want.current.text.length }; draw(); } };
    document.addEventListener('visibilitychange', hidden);
    return () => { cancelAnimationFrame(id); document.removeEventListener('visibilitychange', hidden); };
  }, [behind]);
  return { text: behind ? text.slice(0, n) : text, whole: !behind };
}
