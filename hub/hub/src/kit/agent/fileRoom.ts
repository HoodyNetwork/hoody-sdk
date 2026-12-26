// How tall the opened text of a file may be on an approval card: half the screen (the stylesheet), and less where the log the card
// stands in is lower, so that the question, the text and the buttons that answer it are in view together. The text scrolls by itself.
import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';
import { CARD_GAP, bringCard } from './cardPlace';

/** A height worth keeping the question in view for; below it the question gives way first, then what stands under the buttons. */
export const FILE_ROOM_GOOD = 140;
/** Never lower than this: a handful of lines. */
export const FILE_ROOM_MIN = 96;

/** `rests`: what stands in view besides the text, the widest view first. The first that leaves the text a good height, else the last. */
export function fileRoom(room: number, rests: readonly number[]): { view: number; height: number } {
  const heights = rests.map((rest) => Math.floor(room - rest - CARD_GAP));
  const good = heights.findIndex((h) => h >= FILE_ROOM_GOOD);
  const view = good < 0 ? heights.length - 1 : good;
  return { view, height: Math.max(FILE_ROOM_MIN, heights[view] ?? 0) };
}

/** The nearest box around the card that scrolls down, else the page's. */
function logAround(card: Element): HTMLElement {
  for (let p = card.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o === 'auto' || o === 'scroll') return p;
  }
  return document.documentElement;
}

/** `ref`: around the text while it is open. `reveal`: called when the person opens it, so that the buttons come into view with it. */
export function useFileRoom(open: boolean): { ref: RefObject<HTMLDivElement | null>; reveal: () => void } {
  const ref = useRef<HTMLDivElement>(null);
  const asked = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current;
    const card = el?.closest<HTMLElement>('[data-ask-gate]');
    if (!open || !el || !card) return undefined;
    const log = logAround(card);
    /** The lower edge of the view chosen: the card's end, or the last button that answers. */
    const measure = (): Element => {
      const answers = [...card.querySelectorAll('[aria-keyshortcuts="Y"], [aria-keyshortcuts="N"]')].at(-1) ?? card;
      // From the question to the card's end; from the count over the text to the card's end; from there to the last button.
      const count = el.previousElementSibling ?? el;
      const views = [[card.querySelector('h3') ?? card, card], [count, card], [count, answers]] as const;
      if (log.clientHeight <= 0) return card;
      const own = el.getBoundingClientRect().height;
      const { view, height } = fileRoom(log.clientHeight, views.map(([from, to]) => to.getBoundingClientRect().bottom - from.getBoundingClientRect().top - own));
      el.style.setProperty('--file-room', `${height}px`);
      return view === 0 ? card : views[view]![1];
    };
    const to = measure();
    if (asked.current) {
      bringCard(log, card);
      // The question is above the edge: the buttons stand on the lower one.
      const under = to.getBoundingClientRect().bottom - (log === document.documentElement ? log.clientHeight : log.getBoundingClientRect().bottom);
      if (log.clientHeight > 0 && under > 0) log.scrollTop += Math.ceil(under + CARD_GAP / 2);
    }
    asked.current = false;
    if (typeof ResizeObserver === 'undefined') return undefined;
    // The card too: a reason that is being written takes room from the text, not from the buttons.
    const ro = new ResizeObserver(() => { measure(); });
    ro.observe(log);
    ro.observe(card);
    return () => ro.disconnect();
  }, [open]);
  const reveal = useCallback(() => { asked.current = true; }, []);
  return { ref, reveal };
}
