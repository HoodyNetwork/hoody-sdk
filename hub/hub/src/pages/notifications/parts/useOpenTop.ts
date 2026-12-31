// The card of an opened notice begins on the line of the page's first card, whatever stands in the page's head.
import { useLayoutEffect, type RefObject } from 'react';

/** The card's place where the list is not beside it. */
const LEAST = 16;

/** How far down `el` begins inside the part of the page both columns share, however far its own column is scrolled. */
function topIn(el: Element, pane: Element): number {
  let top = el.getBoundingClientRect().top - pane.getBoundingClientRect().top;
  for (let up = el.parentElement; up && !up.contains(pane); up = up.parentElement) top += up.scrollTop;
  return Math.round(top);
}

export function useOpenTop(column: RefObject<HTMLElement | null>, card: RefObject<HTMLElement | null>, open: string | undefined): void {
  useLayoutEffect(() => {
    const list = column.current;
    const pane = card.current?.parentElement;
    if (!open || !list || !pane) return;
    const place = () => {
      const first = list.querySelector('section');
      const isSeen = !!first && first.getBoundingClientRect().width > 0;
      card.current?.style.setProperty('--open-top', `${isSeen ? Math.max(LEAST, topIn(first, pane)) : LEAST}px`);
    };
    place();
    if (typeof ResizeObserver === 'undefined') return;
    const sizes = new ResizeObserver(place);
    sizes.observe(list);
    if (list.firstElementChild) sizes.observe(list.firstElementChild);
    return () => sizes.disconnect();
  }, [column, card, open]);
}
