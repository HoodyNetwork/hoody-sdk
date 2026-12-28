// What one reads stays where it is on the screen when the pane around it gets wider, narrower or taller (the list folds away,
// the detail stands alone). One look before the change and one after it: no loop, no observer.
import { type RefObject, useLayoutEffect, useRef } from 'react';

interface Place {
  el: Element;
  top: number;
  box: HTMLElement;
  /** The reader is at the end of the box: it stays at the end, whatever its new height. */
  end: boolean;
}

const scrolls = (el: HTMLElement): boolean => el.scrollHeight - el.clientHeight > 1 && /auto|scroll/.test(getComputedStyle(el).overflowY);

function boxOf(el: Element, root: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && root.contains(p); p = p.parentElement) if (scrolls(p)) return p;
  return null;
}

/** The line in the middle of the pane that scrolls. */
function readPlace(root: HTMLElement | null): Place | null {
  if (!root || typeof document.elementFromPoint !== 'function') return null;
  const r = root.getBoundingClientRect();
  if (r.height === 0) return null;
  for (const part of [0.45, 0.6, 0.3, 0.75]) {
    const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * part);
    const box = el && root.contains(el) ? boxOf(el, root) : null;
    if (el && box) return { el, top: el.getBoundingClientRect().top, box, end: box.scrollHeight - box.scrollTop - box.clientHeight < 2 };
  }
  return null;
}

/** Keeps the reading place in `root` while `shape` changes. */
export function useKeptPlace(root: RefObject<HTMLElement | null>, shape: string): void {
  const drawn = useRef(shape);
  const place = useRef<Place | null>(null);
  // Read while the old shape still stands: this draw's commit changes it.
  if (drawn.current !== shape && place.current === null) place.current = readPlace(root.current);
  useLayoutEffect(() => {
    if (drawn.current === shape) return;
    drawn.current = shape;
    const p = place.current;
    place.current = null;
    if (!p || !p.el.isConnected || !p.box.isConnected) return;
    p.box.scrollTop += p.el.getBoundingClientRect().top - p.top;
    // The end of the conversation stays in sight too when what is under that line got taller; a few pixels are no reason to move.
    if (p.end && p.box.scrollHeight - p.box.scrollTop - p.box.clientHeight > 8) p.box.scrollTop = p.box.scrollHeight;
  }, [shape]);
}
