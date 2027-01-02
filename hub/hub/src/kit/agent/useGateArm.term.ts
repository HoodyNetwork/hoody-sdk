// useGateArm in a terminal: the web's rule (useGateArm.ts) with two differences. One key answers, so a request that comes to an empty
// place waits its moment too, as in GateCard.term.tsx. And a key held down comes as one press after another, so a refused one starts the
// moment again: it ends once the key was let go. The moment starts when the change is on the screen (term/prim/drawn.ts).
import { useCallback, useLayoutEffect, useRef } from 'react';
import { onceDrawn } from '../../term/prim/drawn';
import { useRenderer } from '../../term/prim/engine';
import { GATE_ARM, gateArmed } from './gateArm';
import type * as Web from './useGateArm';

export const useGateArm: typeof Web.useGateArm = (keys, { arrivals = true } = {}) => {
  const renderer = useRenderer();
  const was = useRef<readonly string[]>([]);
  /** Since when the requests that wait now are on the screen. Not there yet: no answer counts, however long that takes. */
  const changed = useRef(Number.NEGATIVE_INFINITY);
  useLayoutEffect(() => {
    const now = keys.split(' ').filter(Boolean);
    const left = was.current.some((k) => !now.includes(k));
    const came = now.some((k) => !was.current.includes(k));
    was.current = now;
    // Still not drawn: another change came first, or the page was hidden meanwhile and is shown again.
    if (!left && !(arrivals && came) && changed.current !== Number.POSITIVE_INFINITY) return undefined;
    changed.current = Number.POSITIVE_INFINITY;
    return onceDrawn(renderer, () => { changed.current = GATE_ARM.now(); });
  }, [keys, arrivals, renderer]);
  return useCallback(() => {
    if (gateArmed(changed.current)) return true;
    if (changed.current !== Number.POSITIVE_INFINITY) changed.current = GATE_ARM.now();
    return false;
  }, []);
};
