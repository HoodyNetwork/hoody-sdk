// paint: one press per read.
//
// The engine hands every key of one terminal read to its listeners in one synchronous loop, before React commits
// anything, so a second Enter of the same read meets the control exactly as the first one left it: two Enters in one
// read (a key held a moment too long, a terminal that sends fast) press it twice, each time with what the first press
// did not yet show. A surface's primary action (a dialog's primary, the kit button of a drawer's primary slot) takes one
// press per read: a second press of the same control in the same read does nothing. The latch ends with the read (a
// microtask, which runs only once the read's loop is over), so any later read presses it as it always did.
import { useCallback, useRef } from 'react';

/**
 * One press per read for one control (see the header). Returns `run(fn)`: runs `fn` and returns true, or returns false
 * (and runs nothing) when this control was already pressed in the same read.
 */
export function useOncePerRead(): (fn: () => void) => boolean {
  const held = useRef(false);
  return useCallback((fn: () => void): boolean => {
    if (held.current) return false;
    held.current = true;
    // Ends with the read, whatever the press did (a throw included).
    queueMicrotask(() => { held.current = false; });
    fn();
    return true;
  }, []);
}
