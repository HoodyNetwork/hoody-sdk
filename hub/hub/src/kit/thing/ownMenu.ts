// A name with three dots (ThingDots) after it: a right click on it, the menu key and "." open the same menu, at the dots. For names
// whose menu has all that the browser's own one does (a new tab, copy the link); with Shift a right click still opens that one.
import type { KeyboardEvent, MouseEvent } from 'react';

/** A name without dots ("/" in a path line) has the menu at itself: focus comes back there. */
const dotsIn = (box: Element) => box.querySelector('[data-thing-dots]') ?? box.querySelector('a, button') ?? box;

/** For the element around the name and its dots. */
export const ownMenu = (open: (at: Element) => void) => ({
  onContextMenu: (e: MouseEvent<HTMLElement>) => {
    // A menu or a window that was opened from here is a portal: its presses come by here too, and are not this name's.
    if (!e.currentTarget.contains(e.target as Node) || (e.shiftKey && e.button === 2)) return;
    e.preventDefault();
    e.stopPropagation();
    open(dotsIn(e.currentTarget));
  },
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== '.' || e.ctrlKey || e.metaKey || e.altKey || !e.currentTarget.contains(e.target as Node)) return;
    e.preventDefault();
    e.stopPropagation();
    open(dotsIn(e.currentTarget));
  },
});
