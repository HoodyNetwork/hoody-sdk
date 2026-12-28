// The page region's height, so the list of places is exactly as tall as what shows, and whether the page is seen. Web only: the terminal draws the page before for
// this address (PlacesPage.term.tsx) and never loads this file.
import { hostEnv } from '@core';
import { useLayoutEffect, useState } from 'react';

/** Whether nobody sees the page now (another tab, a minimised window). */
export const pageHidden = (): boolean => typeof document !== 'undefined' && document.visibilityState === 'hidden';

export function useRegionHeight(): number | null {
  const [h, setH] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (hostEnv().browserPage !== true) return;
    const el = document.getElementById('hub-main');
    if (!el) return;
    const measure = () => setH(el.clientHeight > 0 ? el.clientHeight : null);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return h;
}
