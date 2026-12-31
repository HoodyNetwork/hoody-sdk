// How much room the page has, and which of its arrangements fits it. Measured on the page's own element, never on the
// window: beside the Hub's side bar the same window leaves less.
import { hostEnv } from '@core';
import { createContext, useContext, useLayoutEffect, useState, type RefObject } from 'react';

export interface Box { w: number; h: number }

/** An element's inner size, kept up to date. Zero until it is known (and where nothing is laid out, as in a test). */
export function useBox(ref: RefObject<HTMLElement | null>): Box {
  const [box, setBox] = useState<Box>({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const look = (): void => setBox((b) => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref]);
  return box;
}

/** How high each child of a list stands, looked at again when its content (`of`) or its width changes. The list stands there
 *  once unseen (.probe), as wide as the one people see. Zeros where nothing is laid out. */
export function useHeights(list: RefObject<HTMLElement | null>, of: unknown, width: number): readonly number[] {
  const [heights, setHeights] = useState<readonly number[]>([]);
  useLayoutEffect(() => {
    const now = [...(list.current?.children ?? [])].map((x) => (x instanceof HTMLElement ? x.offsetHeight : 0));
    setHeights((was) => (was.length === now.length && was.every((h, i) => h === now[i]) ? was : now));
  }, [list, of, width]);
  return heights;
}

/** Whether what stands in this row needs a second line at its normal size: true asks for smaller parts, so a longer word never
 *  pushes the last button out of the window. `of` says what stands in it; with other parts or another width it is asked anew.
 *  False where nothing is laid out. */
export function useTight(row: RefObject<HTMLElement | null>, of: string): boolean {
  const { w, h } = useBox(row);
  const now = `${w} ${of}`;
  const [tight, setTight] = useState('');
  useLayoutEffect(() => {
    const first = row.current?.firstElementChild, last = row.current?.lastElementChild;
    if (first instanceof HTMLElement && last instanceof HTMLElement && last.offsetTop >= first.offsetTop + first.offsetHeight && first.offsetHeight > 0) setTight(now);
  }, [row, now, h]);
  return tight === now;
}

/** How much these words must be shortened to stand in two lines (or in `most`), so a line of the page never grows over what stands below it: 0
 *  for all of them, then one step after the other, at most `steps`. `of` says what stands there; with other words or another
 *  width it begins anew. 0 where nothing is laid out. */
export function useLines(words: RefObject<HTMLElement | null>, steps: number, of: string, most = 2): number {
  const { w } = useBox(words);
  const now = `${w} ${of}`;
  const [short, setShort] = useState({ of: '', by: 0 });
  const by = short.of === now ? short.by : 0;
  useLayoutEffect(() => {
    const el = words.current;
    const line = el && hostEnv().browserPage === true ? parseFloat(getComputedStyle(el).lineHeight) : NaN;
    if (el && by < steps && el.offsetHeight > most * line + 1) setShort({ of: now, by: by + 1 });
  }, [words, steps, most, now, by]);
  return by;
}

export interface Room {
  /** Question and work stand side by side. */
  wide: boolean;
  /** Side by side with little width: the left frame is narrower and "In my words" is a pencil. */
  compact: boolean;
  /** Little height: answers and gaps are smaller. */
  low: boolean;
  /** Less height than the smallest phone's own page has (the Hub's bars stand above and below it). */
  tiny: boolean;
  /** Much width and hardly any height (a phone on its side, a page at 200 %): the answers stand beside the question, and the
   *  work is reached from the line at the top, as on a phone. */
  flat: boolean;
  /** Something is laid out at all, so things may move. */
  real: boolean;
}

export function roomOf({ w, h }: Box): Room {
  const real = w > 0 && h > 0;
  // Two frames need more height than one: under it the question and its answers have the page for themselves.
  const flat = real && w >= 640 &&h < (w >= 760 ? 560 : 400);
  const wide = w >= 760 && !flat;
  return { wide, compact: !wide || w < 1040, low: real && h < (wide ? 784 : 690), tiny: real && !wide && !flat && h < 508, flat, real };
}

/** How much of the page the keyboard of a phone or a tablet leaves free while somebody writes in the card's own field; null
 *  while none lies over it. Such a keyboard covers the page and tells it nothing: only the visual viewport gets smaller. The
 *  room above stays as it was measured without it, so no part of the page comes or goes while one writes. */
export function useTyping(ref: RefObject<HTMLElement | null>): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const view = window.visualViewport;
    if (!el || !view) return undefined;
    const look = (): void => {
      const at = document.activeElement;
      // Pinched larger, the viewport is small without any keyboard.
      if (view.scale > 1 || view.height > window.innerHeight - 80 || !at || !el.contains(at) || !at.closest('[data-feed-place]')) return setLeft(null);
      // On the button beside the field, while the keyboard still goes: nothing moves yet.
      if (!(at instanceof HTMLTextAreaElement)) return undefined;
      const { top, height } = el.getBoundingClientRect();
      const free = Math.round(view.offsetTop + view.height - top);
      return setLeft(free > 0 && free < height ? free : null);
    };
    view.addEventListener('resize', look);
    view.addEventListener('scroll', look);
    // Not when the focus leaves the field: that is the press on "Use these words", and the button must not move from under the
    // finger. The keyboard goes then, and that is heard above.
    el.addEventListener('focusin', look);
    return () => {
      view.removeEventListener('resize', look);
      view.removeEventListener('scroll', look);
      el.removeEventListener('focusin', look);
    };
  }, [ref]);
  return left;
}

export const RoomContext = createContext({ ...roomOf({ w: 0, h: 0 }), width: 0 });
export const useRoom = () => useContext(RoomContext);

/** Whether an element is at least this high. False until it was looked at once, so nothing begins in a place that turns out too
 *  low; true where nothing is laid out. */
export function useFits(ref: RefObject<HTMLElement | null>, least: number): boolean {
  const { real } = useRoom();
  const { h } = useBox(ref);
  const [looked, setLooked] = useState(false);
  useLayoutEffect(() => setLooked(true), []);
  return looked && (!real || h >= least);
}
