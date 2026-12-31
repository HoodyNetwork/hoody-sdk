import { useSearchParam } from '@kit';
import { useEffect, useRef } from 'react';

/** Like ?new=1, an action link asks once. The existing opener captures the current row
 * and reads its identity. No confirmation, checked box or authority lives in the URL. */
export function useActionLink(prefix: string, ready: boolean, review: (action: string) => void, param = 'win') {
  const [win, setWin] = useSearchParam(param);
  const taken = useRef<string | null>(null);
  useEffect(() => {
    if (typeof win !== 'string' || !win.startsWith(prefix)) {
      taken.current = null;
      return;
    }
    if (!ready || taken.current === win) return;
    taken.current = win;
    setWin(undefined, { replace: true, keepScroll: true });
    review(win.slice(prefix.length));
  }, [win, setWin, prefix, ready, review]);
}

export function ActionLink({ prefix, review }: { prefix: string; review: (action: string) => void }) {
  useActionLink(prefix, true, review);
  return null;
}
