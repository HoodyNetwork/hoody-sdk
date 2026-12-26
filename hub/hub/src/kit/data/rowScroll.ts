// The box a long table's rows scroll in, for the virtualizer (DataTable). A table in a region of its own, or under a most
// height, scrolls in its own box. One that is part of a page does not: its box is as tall as its rows, and the page
// around it scrolls. Asked by layout and never by a prop, because the same table can be either: a region that gives it
// no height, a phone's page that scrolls as a whole.
import { observeElementOffset } from '@tanstack/react-virtual';
import { useCallback, useEffect, useLayoutEffect, useState, type RefObject } from 'react';

/** The virtualizer's own watch on a box's scroll, told at once where the box stands. It takes a box it has just been
 *  given to stand at 0 and scrolls it there: a page scrolled half way down would jump to its top. */
export const observeScrollFromNow: typeof observeElementOffset = (instance, cb) => {
  if (instance.scrollElement) cb(instance.scrollElement.scrollTop, false);
  return observeElementOffset(instance, cb);
};

export interface RowScroll {
  /** The box, or null before the first look. */
  box: HTMLElement | null;
  /** How far down the box's content the rows begin, in px. 0 in the table's own box. */
  margin: number;
}

/** The nearest box around `el` that scrolls down (overflow auto or scroll, with something to scroll), else the document's. */
function scrollBoxAround(el: HTMLElement): HTMLElement {
  const root = document.documentElement;
  for (let p = el.parentElement; p && p !== document.body && p !== root; p = p.parentElement) {
    if (p.scrollHeight <= p.clientHeight + 1) continue;
    const o = getComputedStyle(p).overflowY;
    if (o === 'auto' || o === 'scroll') return p;
  }
  return (document.scrollingElement as HTMLElement | null) ?? root;
}

function look(own: HTMLElement): RowScroll {
  // As tall as all it holds: nothing scrolls in it. A box with no layout (hidden, a test DOM) has no height to tell by
  // and stays the table's own.
  const open = own.scrollHeight > 0 && own.scrollHeight <= own.clientHeight + 1;
  const rows = open ? own.querySelector<HTMLElement>(':scope > table > tbody') : null;
  if (!rows) return { box: own, margin: 0 };
  const box = scrollBoxAround(own);
  // The document's own box starts at the window's top, however far it is scrolled.
  const top = box === document.scrollingElement || box === document.documentElement ? 0 : box.getBoundingClientRect().top + box.clientTop;
  return { box, margin: rows.getBoundingClientRect().top - top + box.scrollTop };
}

/**
 * The box the rows of the table in `own` (its scroll box) scroll in, while `on`. Looked at after every render, and when
 * a box around the table changes its size: what opens or closes above the rows moves them down or up in the page.
 */
export function useRowScroll(own: RefObject<HTMLElement | null>, on: boolean): RowScroll {
  const [at, setAt] = useState<RowScroll>({ box: null, margin: 0 });
  const read = useCallback(() => {
    if (!own.current) return;
    const now = look(own.current);
    setAt((cur) => (cur.box === now.box && Math.abs(cur.margin - now.margin) < 0.5 ? cur : now));
  }, [own]);
  useLayoutEffect(() => {
    if (on) read();
  });
  useEffect(() => {
    if (!on || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    for (let p = own.current; p; p = p.parentElement) ro.observe(p);
    return () => ro.disconnect();
  }, [on, own, read]);
  return at;
}
