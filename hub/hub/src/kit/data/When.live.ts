// The clock of When's live past moment (`live="past"`), shared by When.tsx and When.term.tsx: the words at the time
// now, re-read on the cadence their age needs (When.pure.ts pastCadence), through the kit's one clock hook. Only the
// part that calls it re-renders when the clock moves; the page around it does not.
import { useState } from 'react';
import { useNow } from '../useNow';
import { pastAge, pastCadence, pastWords } from './When.pure';

/** The relative words of a past moment (epoch ms) now ("now", "3 minutes ago"), kept current: null while it is more
 *  than PAST_SKEW_MS ahead of this device's clock (the caller shows its date then). One moment per mounted caller:
 *  When keys its part by the moment, so a new moment starts with a fresh clock. */
export function usePastWords(at: number): string | null {
  const [every, setEvery] = useState(() => pastCadence(pastAge(at, Date.now())));
  const now = useNow(true, every);
  // The cadence follows the age: set while rendering (React's stored-state pattern), so the next tick uses it.
  const need = pastCadence(pastAge(at, now));
  if (need !== every) setEvery(need);
  return pastWords(at, now);
}
