// A long list draws in full only the rows in view and those shortly before and after; the others stand as their plain name in the
// same height, so the scroll bar, the browser's own search and a screen reader have the whole list. A row once drawn in full stays so.
import { useCallback, useLayoutEffect, useRef, useState } from 'react';

/** How far beyond the visible part rows are drawn already. */
const AHEAD = 600;

type Say = () => void;
interface Watch { io: IntersectionObserver; says: Map<Element, Say> }
const watches = new WeakMap<Element, Watch>();

function scrollerOf(el: Element): Element | null {
  for (let at = el.parentElement; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if (overflowY === 'auto' || overflowY === 'scroll') return at;
  }
  return null;
}

/** One observer for all rows of a list. The list is the row's parent: its scroller is looked for once. */
function watch(el: Element, say: Say): () => void {
  const list = el.parentElement;
  if (!list) { say(); return () => undefined; }
  let w = watches.get(list);
  if (!w) {
    const says = new Map<Element, Say>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); says.get(e.target)?.(); says.delete(e.target); }
    }, { root: scrollerOf(el), rootMargin: `${AHEAD}px 0px` });
    watches.set(list, w = { io, says });
  }
  const { io, says } = w;
  says.set(el, say);
  io.observe(el);
  return () => { io.unobserve(el); says.delete(el); };
}

/** `[ref, near]` for a row: `ref` on the element that stays the same in both forms. `now`: drawn in full from the start. */
export function useNear(now: boolean): [ref: (el: HTMLElement | null) => void, near: boolean] {
  const [came, setCame] = useState(now || typeof IntersectionObserver === 'undefined');
  if (now && !came) setCame(true); // full once, full for good: also when it is no longer the open one or among the first
  const near = came || now;
  const at = useRef<HTMLElement | null>(null);
  const had = useRef(false);
  const ref = useCallback((el: HTMLElement | null) => { at.current = el; }, []);
  useLayoutEffect(() => {
    const el = at.current;
    if (near || !el) return undefined;
    return watch(el, () => {
      // Its link is made anew: the keyboard stays on it.
      had.current = el.contains(document.activeElement);
      setCame(true);
    });
  }, [near]);
  useLayoutEffect(() => {
    if (!near || !had.current) return;
    had.current = false;
    at.current?.querySelector<HTMLElement>('[data-row]')?.focus({ preventScroll: true });
  }, [near]);
  return [ref, near];
}
