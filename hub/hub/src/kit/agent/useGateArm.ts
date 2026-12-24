// useGateArm: an answer counts only for the request that was on screen when the person pressed. When a waiting request goes
// and another takes its place (or moves up under the pointer), a press already on its way was meant for the old one, so
// for GATE_ARM.ms after such a change the host ignores every answer. In a browser that moment starts when the change is
// drawn: a page that hangs before it draws would else let the moment pass unseen. In a terminal, where one key answers, a
// request that comes to an empty place waits that long too (as GateCard.term.tsx).
import { useCallback, useLayoutEffect, useRef } from 'react';
import { hostEnv } from '@core';
import { GATE_ARM, gateArmed } from './gateArm';

/** For the host that draws the requests. `keys`: those waiting now, one space between. Ask the answer at the press.
 *  `arrivals: false`: the host's cards wait by themselves when they come (the terminal's conversation), so only a request
 *  that goes counts here and one more waiting holds up no answer to the first. */
export function useGateArm(keys: string, { arrivals = true }: { arrivals?: boolean } = {}): () => boolean {
  const was = useRef<readonly string[]>([]);
  const changed = useRef(Number.NEGATIVE_INFINITY);
  const frame = useRef(0);
  useLayoutEffect(() => {
    const web = hostEnv().browserPage === true;
    const now = keys.split(' ').filter(Boolean);
    const left = was.current.some((k) => !now.includes(k));
    const came = now.some((k) => !was.current.includes(k));
    was.current = now;
    if (!left && !(arrivals && came && (!web || !gateArmed(changed.current)))) return;
    if (!web) {
      changed.current = GATE_ARM.now();
      return;
    }
    // Not drawn yet: no answer counts, however long that takes.
    changed.current = Number.POSITIVE_INFINITY;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => { changed.current = GATE_ARM.now(); });
  }, [keys, arrivals]);
  // A terminal has no frames: naming them there ends the Hub. A layout effect, so that hiding takes the frame away in the same
  // step: a frame drawn after it would start the moment for a request nobody sees.
  useLayoutEffect(() => {
    if (hostEnv().browserPage !== true) return undefined;
    // A page kept loaded was hidden before the change was drawn, which took its frame away, or before its moment was over.
    // Shown again, it is drawn now; without a new frame no answer would ever count.
    if (changed.current === Number.POSITIVE_INFINITY) {
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(() => { changed.current = GATE_ARM.now(); });
    }
    return () => {
      cancelAnimationFrame(frame.current);
      // Hidden within the moment: the new request was not seen for the whole of it, so it starts again when shown.
      if (!gateArmed(changed.current)) changed.current = Number.POSITIVE_INFINITY;
    };
  }, []);
  return useCallback(() => gateArmed(changed.current), []);
}
