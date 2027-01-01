// The room of the menus and lists that may not lie over the top bar (frameEdge, kit/hubFrame.ts; its place in kit/base.css): never seen, only
// measured. Without the bar (focus mode) it is the whole frame: it always stands, since an open menu keeps the one it was given.
import { useLayoutEffect, useRef } from 'react';

export function HubRoom({ bar }: { bar: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  // A phone's keyboard covers the window's lower part and changes no style: the room ends above it, so a list at a field turns upwards.
  useLayoutEffect(() => {
    const room = ref.current, view = window.visualViewport;
    if (!room || !view) return;
    // Counted at every zoom, as React Aria does by itself: an iPhone zooms into a field with small text while its keyboard is open.
    const fit = () => {
      const covered = Math.round(document.documentElement.clientHeight - view.offsetTop - view.height);
      if (covered > 1) room.style.insetBlockEnd = `${covered}px`;
      else room.style.removeProperty('inset-block-end');
    };
    fit();
    view.addEventListener('resize', fit);
    view.addEventListener('scroll', fit);
    return () => {
      view.removeEventListener('resize', fit);
      view.removeEventListener('scroll', fit);
    };
  }, []);
  return <div ref={ref} data-hub-room={bar ? '' : 'whole'} aria-hidden="true" />;
}
