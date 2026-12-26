// The terminal's sibling of personBusy.ts: an open layer that takes the keys (a dialog, a menu). A terminal has no document
// to ask for the focused field.
import { useCallback, useRef } from 'react';
import { useLayerCount } from '../term/prim/Overlay';
import type * as Web from './personBusy';

/** A function that answers it at the time of the call (one identity for the life of the caller). */
export const usePersonBusy: typeof Web.usePersonBusy = () => {
  const layers = useLayerCount({ trapping: true });
  const now = useRef(layers);
  now.current = layers;
  return useCallback(() => now.current > 0, []);
};

/** An open layer is all a terminal can tell, so both are one. */
export const useLayerOpen: typeof Web.useLayerOpen = usePersonBusy;
