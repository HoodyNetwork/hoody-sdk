// A list that only goes out of sight (React Activity) comes back at the place where it was left. A hidden box forgets how far it was
// scrolled, and several lists in one box would each take over the place of the one before.
import { useLayoutEffect, useRef, type RefObject } from 'react';

/** Boxes that stand further down, as their last scroll said. To ask the box itself, or to tell it, has the browser lay the whole page
 *  out at once: a press on another area waited 0.1 s for it, for a list that stands at its start anyway. */
const moved = new WeakSet<HTMLElement>();

/** `ref`: something in the list. `box`: what scrolls, as a selector around it; without one it is `ref` itself. */
export function useKeptScroll(ref: RefObject<HTMLElement | null>, box?: string): void {
  const at = useRef(0);
  useLayoutEffect(() => {
    const el = box ? ref.current?.closest<HTMLElement>(box) : ref.current;
    if (!el) return;
    const note = () => { at.current = el.scrollTop; if (at.current) moved.add(el); else moved.delete(el); };
    if (at.current || moved.has(el)) el.scrollTop = at.current;
    el.addEventListener('scroll', note, { passive: true });
    return () => el.removeEventListener('scroll', note);
  }, [ref, box]);
}
