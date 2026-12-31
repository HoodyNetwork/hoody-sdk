// The page region's height, so the list of places is exactly as tall as what shows, and whether the page is seen. Web only: the terminal draws the page before for
// this address (PlacesPage.term.tsx) and never loads this file.
import { hostEnv } from '@core';
import { useLayoutEffect, useState, type RefObject } from 'react';

/** Whether nobody sees the page now (another tab, a minimised window). */
export const pageHidden = (): boolean => typeof document !== 'undefined' && document.visibilityState === 'hidden';

/** The wrapper decides whether the rail and preview fit. The frame inside it gives the
 * rail its height and drag limit. Neither needs another layout read during a resize. */
export function useRegionSize(wrapper: RefObject<HTMLElement | null>, frame: RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState<number>();
  const [room, setRoom] = useState<number>();
  const [height, setHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (hostEnv().browserPage !== true) return;
    const page = wrapper.current;
    const el = frame.current;
    if (!page || !el) return;
    setWidth(page.clientWidth || undefined);
    setRoom(el.clientWidth || undefined);
    setHeight(el.clientHeight || null);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === page) setWidth(entry.contentRect.width || undefined);
        if (entry.target === el) {
          setRoom(entry.contentRect.width || undefined);
          setHeight(entry.contentRect.height || null);
        }
      }
    });
    ro.observe(page);
    ro.observe(el);
    return () => ro.disconnect();
  }, [wrapper, frame]);
  return { width, room, height };
}
