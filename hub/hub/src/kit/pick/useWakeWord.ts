// The one word that brings a computer back, for every button that does: a paused one goes on where it was, so it says Resume; one that is
// off says Start.
import { useCallback } from 'react';
import { useStrings } from '../strings';
import strings from './strings.en.json';

/** `shown`: the computer's state in core's words (computerDisplayState, computerShownState). */
export function useWakeWord(): (shown: string | undefined) => string {
  const t = useStrings(strings);
  return useCallback((shown) => t(shown === 'paused' ? 'power.resume' : 'power.start'), [t]);
}
