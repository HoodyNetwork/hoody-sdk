// Like the Take snapshot link, a link to an existing row asks its owner to open a window once.
// Only the owner knows whether the live row still offers it. The link never holds a draft or a confirmation.
import type { useSearchParam } from '@kit';
import { createContext, useContext, useEffect, useRef } from 'react';

type Address = ReturnType<typeof useSearchParam>;
export const ComputerWindows = createContext<Address | null>(null);

export function useWindowRequest(prefix: string, waiting: boolean, open: (request: string) => void, address?: Address) {
  const parent = useContext(ComputerWindows);
  const route = address ?? parent;
  const win = route?.[0];
  const setWin = route?.[1];
  const consumed = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!setWin || typeof win !== 'string' || !win.startsWith(prefix)) {
      consumed.current = undefined;
      return;
    }
    if (waiting || win === consumed.current) return;
    consumed.current = win;
    setWin(undefined, { replace: true, keepScroll: true });
    open(win.slice(prefix.length));
  }, [win, setWin, waiting, prefix, open]);
}
