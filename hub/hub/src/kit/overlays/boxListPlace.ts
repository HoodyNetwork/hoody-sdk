// Where the list of a message box opens ("/", "@"), and how tall it may be. The one place for it: a list takes useBoxList and sets no
// place of its own.
//   - It opens to the side with more room, chosen as it opens. Typing never turns it round: only a window of another size does, or a
//     side that has no room left.
//   - It never covers the top bar and never leaves the window (nor goes behind a phone's keyboard): its height is the room that is there,
//     and the list scrolls inside it.
//   - It stands in the browser's top layer, so nothing around the box cuts it and nothing drawn after the box covers it.
import { type RefObject, useLayoutEffect } from 'react';
import { hostEnv } from '@core';
import { frameEdge } from '../hubFrame';

/** Between the box and its list, and between the list and the edge it may not cross. */
export const LIST_GAP = 8;
/** With less than this on its side, and more on the other, it turns round. */
const LEAST = 120;

export interface ListSize {
  /** The tallest and the widest it gets, in px. */
  tall: number;
  wide?: number;
}
interface Line { top: number; bottom: number }

/** The room over and under the box, between the top bar and the lower edge of what is seen. */
export const listRoom = (box: Line, seen: Line): { over: number; under: number } => ({
  over: Math.max(0, box.top - seen.top - 2 * LIST_GAP),
  under: Math.max(0, seen.bottom - box.bottom - 2 * LIST_GAP),
});

/** Under the box, or over it. `was`: the side it stands on already, kept while it has room. */
export function listBelow({ over, under }: { over: number; under: number }, was?: boolean): boolean {
  if (was !== undefined && (was ? under : over) >= LEAST) return was;
  return under > over;
}

/** What is seen of the page, without its top bar (frameEdge: the room the shell keeps for menus). */
function seenNow(): Line {
  const view = window.visualViewport;
  const top = view?.offsetTop ?? 0;
  return { top: Math.max(top, frameEdge().boundaryElement?.getBoundingClientRect().top ?? 0), bottom: view ? top + view.height : window.innerHeight };
}

/** Places the list `at` beside the element it stands in (the message box), for as long as it is drawn. */
export function useBoxList(at: RefObject<HTMLElement | null>, { tall, wide = Infinity }: ListSize): void {
  useLayoutEffect(() => {
    const el = at.current;
    const box = el?.parentElement;
    if (!el || !box || hostEnv().browserPage !== true) return undefined;
    let below: boolean | undefined;
    const place = () => {
      const r = box.getBoundingClientRect();
      const room = listRoom(r, seenNow());
      below = listBelow(room, below);
      el.toggleAttribute('data-below', below);
      Object.assign(el.style, {
        left: `${r.left}px`, width: `${Math.min(r.width, wide)}px`,
        top: below ? `${r.bottom + LIST_GAP}px` : 'auto', bottom: below ? 'auto' : `${window.innerHeight - r.top + LIST_GAP}px`,
        maxHeight: `${Math.min(tall, below ? room.under : room.over)}px`,
      });
    };
    const anew = () => { below = undefined; place(); };
    // A browser without a top layer keeps the list in the box: the style places it there, on the same side.
    if (typeof el.showPopover !== 'function') {
      el.toggleAttribute('data-below', listBelow(listRoom(box.getBoundingClientRect(), seenNow())));
      return undefined;
    }
    el.setAttribute('popover', 'manual');
    place();
    try { el.showPopover(); } catch { el.removeAttribute('popover'); el.removeAttribute('style'); return undefined; }
    const grown = new ResizeObserver(place);
    grown.observe(box);
    const view = window.visualViewport;
    window.addEventListener('resize', anew);
    view?.addEventListener('resize', anew);
    view?.addEventListener('scroll', place);
    window.addEventListener('scroll', place, true);
    return () => {
      grown.disconnect();
      window.removeEventListener('resize', anew);
      view?.removeEventListener('resize', anew);
      view?.removeEventListener('scroll', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [at, tall, wide]);
}
