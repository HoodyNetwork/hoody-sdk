// The page region's height on the web, so the mail rail is exactly as tall as what shows.
import { hostEnv } from '@core';
import { useLayoutEffect, useState } from 'react';

/** The page region's height, so the rail is exactly as tall as what shows. */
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
