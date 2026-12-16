// The panel viewport hook tracks usable space when a mobile keyboard opens.
import { useLayoutEffect, useRef } from 'react';

/** A keyboard can pan and shrink the visible window without resizing the layout viewport.
 * Follow that window, leaving pinch zoom alone. Only the panel's own body scrolls. */
export function usePanelViewport(open: boolean, heightVar: '--panel-vv-h' | '--drawer-vv-h' = '--panel-vv-h') {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const panel = ref.current;
    const viewport = window.visualViewport;
    if (!open || !viewport || !panel) return;
    const reset = () => {
      panel.style.removeProperty(heightVar);
      panel.style.removeProperty('--panel-vv-top');
    };
    const fit = () => {
      if (viewport.scale > 1 || viewport.height >= window.innerHeight - 1) return reset();
      panel.style.setProperty(heightVar, viewport.height + 'px');
      panel.style.setProperty('--panel-vv-top', viewport.offsetTop + 'px');
    };
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
      reset();
    };
  }, [open, heightVar]);
  return ref;
}
