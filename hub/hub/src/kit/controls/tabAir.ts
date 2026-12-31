// A little more room between the tabs of a row, only where the whole row has the room for it. It is tried out: the row gets it, and
// where anything is then wider than its box or breaks its line, it goes back to the usual room. So it never folds a tab away, never
// makes a row scroll, and never pushes what stands beside it onto a line of its own. How much it is stands in joined.module.css.
import { useLayoutEffect, type RefObject } from 'react';
import { hostEnv } from '@core';

const AIR = 'data-tab-air';
/** So many boxes around the row are looked at: its scroller, its line, the head it stands in. */
const AROUND = 5;

/** Reads a width as it is with the usual room. */
export function withoutAir<T>(within: Element, read: () => T): T {
  const row = within.hasAttribute(AIR) ? within : within.querySelector(`[${AIR}]`);
  if (!row) return read();
  row.removeAttribute(AIR);
  const got = read();
  row.setAttribute(AIR, '');
  return got;
}

function tryAir(row: HTMLElement): void {
  if (!row.clientWidth) return; // not drawn
  // The wider gap of a row that ran over until now (peek, Tabs.tsx) says nothing about the room there is.
  const gap = row.style.columnGap;
  const at = [row, row.parentElement].map((el) => el?.scrollLeft ?? 0);
  if (gap) row.style.removeProperty('column-gap');
  row.removeAttribute(AIR);
  const boxes: HTMLElement[] = [];
  for (let el: HTMLElement | null = row; el && boxes.length <= AROUND; el = el.parentElement) boxes.push(el);
  const before = boxes.map((el) => ({ wide: el.scrollWidth, high: el.offsetHeight }));
  row.setAttribute(AIR, '');
  const worse = (el: HTMLElement, was: { wide: number; high: number }) => (el.scrollWidth > el.clientWidth && el.scrollWidth > was.wide) || el.offsetHeight !== was.high;
  if (boxes.some((el, i) => worse(el, before[i]!))) row.removeAttribute(AIR);
  if (!gap) return;
  row.style.columnGap = gap;
  [row, row.parentElement].forEach((el, i) => { if (el && el.scrollLeft !== at[i]) el.scrollLeft = at[i]!; });
}

/** `ref` is the element whose children are the tabs, or holds it (`inside`: its selector). `on`: false keeps the usual room. */
export function useTabAir(ref: RefObject<HTMLElement | null>, on = true, inside?: string): void {
  useLayoutEffect(() => {
    if (hostEnv().browserPage !== true) return undefined; // a terminal lays its rows out itself
    const row = inside ? ref.current?.querySelector<HTMLElement>(inside) : ref.current;
    if (!row) return undefined;
    if (!on) { row.removeAttribute(AIR); return undefined; }
    const look = () => tryAir(row);
    look();
    // Another word, count or open tab (before the paint), another width, and the letters once they have arrived.
    const words = new MutationObserver(look);
    words.observe(row, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['aria-selected', 'aria-current', 'aria-pressed'] });
    const size = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(look);
    for (let el = row.parentElement, n = 0; el && n < AROUND; el = el.parentElement, n += 1) size?.observe(el);
    const fonts: FontFaceSet | undefined = document.fonts;
    fonts?.addEventListener?.('loadingdone', look);
    return () => { words.disconnect(); size?.disconnect(); fonts?.removeEventListener?.('loadingdone', look); };
  }, [ref, on, inside]);
}
