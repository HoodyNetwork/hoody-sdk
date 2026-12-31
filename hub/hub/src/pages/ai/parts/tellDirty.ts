// A step inside a window tells the window that something typed in it would be lost, so closing asks first (the kit's
// Drawer, `dirty`). While its send is out it says no: the answer closes the window, and a lost one is kept by the step.
import { useEffect } from 'react';

export type TellDirty = (dirty: boolean) => void;

export function useTellDirty(dirty: boolean, tell: TellDirty | undefined): void {
  useEffect(() => {
    if (!tell || !dirty) return;
    tell(true);
    return () => tell(false);
  }, [dirty, tell]);
}
