// useGateArm: an answer counts only for the request that was on screen when the person pressed. When a waiting request goes
// and another takes its place (or moves up under the pointer), a press already on its way was meant for the old one, so
// for GATE_ARM.ms after such a change the host ignores every answer. In a browser that moment starts when the change has been
// drawn: a page that hangs before or while it draws would else let the moment pass unseen. It starts for the next request in an
// empty place too, however long the place was empty, and again when the whole call of such a request appears on its card; and a
// press is judged by when it was made, not by when a busy page gets to it. In a terminal, where one key answers, a request that
// comes to an empty place waits that long too (as GateCard.term.tsx).
import { useCallback, useLayoutEffect, useRef } from 'react';
import { hostEnv } from '@core';
import { GATE_ARM, gateArmed } from './gateArm';

/** A frame that took longer than this to draw was seen at its end, not at its start. */
const SLOW_FRAME_MS = 100;

/** In a browser: when the press being answered now was made. A page that hung hears it late. A test's own event has no such time. */
function pressedAt(): number {
  const e = window.event;
  return GATE_ARM.now() - (e?.isTrusted ? Math.max(0, performance.now() - e.timeStamp) : 0);
}

/** For the host that draws the requests. `keys`: those waiting now, one space between. Ask the answer at the press, and only there.
 *  `arrivals: false`: the host's cards wait by themselves when they come (the terminal's conversation), so only a request
 *  that goes counts here and one more waiting holds up no answer to the first. `ready: false`: the card does not show the whole
 *  request yet. `after`: another request stood in this place before the host itself was drawn (its page knows), so the host's first
 *  one follows that. */
export function useGateArm(keys: string, { arrivals = true, ready = true, after = false }: { arrivals?: boolean; ready?: boolean; after?: boolean } = {}): () => boolean {
  const was = useRef<readonly string[]>([]);
  const wasReady = useRef(ready);
  /** A request has gone here: a press meant for it can still come. */
  const follows = useRef(false);
  const changed = useRef(Number.NEGATIVE_INFINITY);
  /** The first request here holds up no answer, but a press made before it was there was not for it. */
  const came1st = useRef(Number.NEGATIVE_INFINITY);
  const frame = useRef(0);
  /** Its frame has come and the page is still busy drawing it: until the next one a real press was made at the old picture. */
  const drawing = useRef(false);
  const start = useCallback(() => {
    // Not drawn yet: no answer counts, however long that takes.
    changed.current = Number.POSITIVE_INFINITY;
    drawing.current = false;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const at = performance.now();
      changed.current = GATE_ARM.now();
      drawing.current = true;
      frame.current = requestAnimationFrame(() => {
        drawing.current = false;
        // A slow page showed it only now.
        if (performance.now() - at > SLOW_FRAME_MS) changed.current = GATE_ARM.now();
      });
    });
  }, []);
  useLayoutEffect(() => {
    const web = hostEnv().browserPage === true;
    const now = keys.split(' ').filter(Boolean);
    const empty = was.current.length === 0;
    const left = was.current.some((k) => !now.includes(k));
    const came = now.some((k) => !was.current.includes(k));
    was.current = now;
    if (left || after) follows.current = true;
    if (!web) {
      if (left || (arrivals && came)) changed.current = GATE_ARM.now();
      return;
    }
    if (left || (arrivals && came && ((empty && follows.current) || !gateArmed(changed.current)))) start();
    else if (came && empty) came1st.current = GATE_ARM.now();
  }, [keys, arrivals, after, start]);
  useLayoutEffect(() => {
    const now = ready && !wasReady.current;
    wasReady.current = ready;
    if (now && arrivals && follows.current && hostEnv().browserPage === true) start();
  }, [ready, arrivals, start]);
  // A terminal has no frames: naming them there ends the Hub. A layout effect, so that hiding takes the frame away in the same
  // step: a frame drawn after it would start the moment for a request nobody sees.
  useLayoutEffect(() => {
    if (hostEnv().browserPage !== true) return undefined;
    // A page kept loaded was hidden before the change was drawn, which took its frame away, or before its moment was over.
    // Shown again, it is drawn now; without a new frame no answer would ever count.
    if (changed.current === Number.POSITIVE_INFINITY) start();
    return () => {
      cancelAnimationFrame(frame.current);
      const unseen = drawing.current;
      drawing.current = false;
      // Hidden within the moment, or before the page had drawn it: the new request was not seen for the whole of it, so it starts
      // again when shown.
      if (unseen || !gateArmed(changed.current)) changed.current = Number.POSITIVE_INFINITY;
    };
  }, [start]);
  return useCallback(() => {
    if (hostEnv().browserPage === true) {
      if (drawing.current && window.event?.isTrusted) return false;
      const at = pressedAt();
      return at >= came1st.current && at - changed.current >= GATE_ARM.ms;
    }
    if (gateArmed(changed.current)) return true;
    // A terminal sends a key held down as one press after another, so a refused one starts the moment again: it ends once the key
    // was let go. A browser marks such repeats, and the kit's buttons drop them.
    changed.current = GATE_ARM.now();
    return false;
  }, []);
}
