// The scrolling body of a drawer and of a dialog. PageUp / PageDown / Home / End scroll it when the focused control does
// not take the key, as a page's body does (kit/layouts/termScroll): text below the last control was out of reach at
// 80x24 (a free server panel's "Renewal and billing"; what "Remove all local data" removes).
import { useEffect, useRef, type RefObject } from 'react';
import { useKeys } from './focus';
import type { ScrollBoxRenderable } from './otui';

/** Scrolls the body on the Page keys. Called inside the Layer, so only that layer's keys. */
export function useBodyKeys(ref: RefObject<ScrollBoxRenderable | null>): void {
  useKeys((k) => {
    const r = ref.current;
    // Nothing to scroll: the key goes on (to a handler inside the body, if one ever takes Page keys).
    if (!r || r.isDestroyed || k.meta || k.ctrl || r.scrollHeight <= r.viewport.height) return false;
    // The page body's steps (kit/layouts/termScroll scrollStep).
    if (k.name === 'pagedown') r.scrollBy(0.9, 'viewport');
    else if (k.name === 'pageup') r.scrollBy(-0.9, 'viewport');
    else if (k.name === 'home') r.scrollTo(0);
    else if (k.name === 'end') r.scrollTo(Number.MAX_SAFE_INTEGER);
    else return false;
    return true;
  });
}

/** Tells `onMore` whether rows of the body are hidden below its view: at first, and after each scroll or change of size. */
export function useMoreBelow(ref: RefObject<ScrollBoxRenderable | null>, onMore: (more: boolean) => void): void {
  const told = useRef(onMore);
  told.current = onMore;
  useEffect(() => {
    const r = ref.current;
    if (!r) return undefined;
    const read = (): void => { if (!r.isDestroyed) told.current(r.scrollTop + r.viewport.height < r.scrollHeight); };
    const { verticalScrollBar: bar, viewport, content } = r;
    bar.on('change', read);
    viewport.on('resize', read);
    content.on('resize', read);
    read();
    return () => { bar.off('change', read); viewport.off('resize', read); content.off('resize', read); };
  }, [ref]);
}
