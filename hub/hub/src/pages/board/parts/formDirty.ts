// A form in the picker tells what holds the picker open whether it was filled in, so a press beside the picker or an Escape asks
// before it goes. A form that leaves (its pick was made, Back) has nothing to ask about any more.
import { useLayoutEffect } from 'react';

export type OnDirty = (dirty: boolean) => void;

/** Reports `dirty` as it changes, and false when the form goes. Before the next key press is handled: an effect that runs later let an
 *  Escape right behind a paste close the picker without the question. */
export function useReportDirty(dirty: boolean, onDirty: OnDirty | undefined): void {
  useLayoutEffect(() => {
    if (!dirty || !onDirty) return;
    onDirty(true);
    return () => onDirty(false);
  }, [dirty, onDirty]);
}
