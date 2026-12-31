import { createContext, useContext, useLayoutEffect } from 'react';
import type { MenuAction } from '../overlays/Menu';

/** Controls in a head can use their named icon form. */
export const HeadCompact = createContext(false);

export type HeadAction = Omit<MenuAction, 'id'>;
export const HeadEntry = createContext<((action?: HeadAction) => void) | null>(null);

/** Announce the control drawn by this child of the head. Its state stays with the child. */
export function useHeadAction(action?: HeadAction) {
  const announce = useContext(HeadEntry);
  useLayoutEffect(() => {
    if (!announce || !action) return;
    announce(action);
    return () => announce();
  }, [announce, action]);
}
