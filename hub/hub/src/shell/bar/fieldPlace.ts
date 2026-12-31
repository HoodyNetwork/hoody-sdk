import { type CSSProperties, type RefObject, useLayoutEffect } from 'react';

export type FieldPlace = CSSProperties & Readonly<Record<'--bar-x' | '--bar-y' | '--bar-w', string>>;

/** Where the bar's field stands now; undefined without a bar. Read it before anything is changed: then the page is laid out already. */
export function readFieldPlace(): FieldPlace | undefined {
  const r = document.querySelector('[data-hub-bar-field]')?.getBoundingClientRect();
  return r && { '--bar-x': `${r.left}px`, '--bar-y': `${r.top}px`, '--bar-w': `${r.width}px` };
}

/** Tells the search window where the bar's field stands, so it grows out of it (find/frame.module.css). Written on the window
 *  itself and only while it is open: a value on the root is inherited by every element, so each new width of the field made the
 *  browser style the whole document again. */
export function useFieldPlace(ref: RefObject<HTMLElement | null>, open: boolean): void {
  useLayoutEffect(() => {
    const el = ref.current;
    const field = open ? document.querySelector('[data-hub-bar-field]') : null;
    if (!el || !field) return undefined;
    const put = () => {
      const r = field.getBoundingClientRect();
      el.style.setProperty('--bar-x', `${r.left}px`);
      el.style.setProperty('--bar-y', `${r.top}px`);
      el.style.setProperty('--bar-w', `${r.width}px`);
    };
    put();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const size = new ResizeObserver(put);
    size.observe(field);
    size.observe(document.body);
    return () => size.disconnect();
  }, [ref, open]);
}
