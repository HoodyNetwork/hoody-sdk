// Whether a part of the page is still on the screen. A press goes on after it: a read before the send, then the send. Whoever
// has left meanwhile gets nothing made for them that was not on its way yet, and no page or sheet changed under them.
import { useCallback, useEffect, useRef } from 'react';

export function useHere(): () => boolean {
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);
  return useCallback(() => here.current, []);
}
