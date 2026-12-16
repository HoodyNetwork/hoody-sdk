// The Activity log's place in the page's one scroll (ActivityTab.tsx ActivityLog: the follow rule, Load older's anchor,
// Show and Jump to newest): which box scrolls it, what part of the screen it shows in, and the document-wide scroll and
// resize hearing. Moved out of ActivityTab.tsx so the terminal (activityScroll.term.ts) answers from its own Scroll.

import { FOLLOW_LINE, SHOW_GAP, toEnd as scrollToEnd } from './activityScroll.pure';
export { FOLLOW_LINE, SHOW_GAP, atEnd, noteSeen } from './activityScroll.pure';

/** The box the log scrolls in: the nearest ancestor that scrolls (the Bot page's detail pane, the phone's main area, a Board
 *  tile), else the page. Asked each time: a resize can move the scroll from one box to another. */
export function scrollerOf(el: HTMLElement | null): HTMLElement | null {
  for (let p = el?.parentElement ?? null; p; p = p.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p;
  }
  return (document.scrollingElement as HTMLElement | null) ?? null;
}
/** Brings an element's top on screen in the page's one scroll, under any stuck bar (the kit Tabs strip), when it is not on
 *  screen already: the Details panel opened from the header may start above the reader's place in a long thread. */
export function bringTopIntoView(el: HTMLElement | null): boolean {
  const v = visibleOf(el);
  const sc = scrollerOf(el);
  if (!el || !v || !sc) return false;
  const r = el.getBoundingClientRect();
  if (r.top >= v.top - 1 && r.top <= v.bottom - SHOW_GAP * 6) return false;
  sc.scrollTop += r.top - v.top - SHOW_GAP;
  return true;
}
export const rowTopIn = (col: HTMLElement | null, seq: number) => col?.querySelector<HTMLElement>(`li[data-seq="${seq}"]`)?.getBoundingClientRect().top;
/** Keeps a row where it is on screen while rows are drawn above it (Load older). Here nothing: the log reads the row's
 *  place before and after (rowTopIn) and scrolls by the difference, as the browser lays out on demand. Returns the
 *  release. */
export const keepRowInPlace = (_col: HTMLElement | null, _seq: number): (() => void) => () => undefined;
/** The part of the screen the log shows in: its scroller's box, below anything stuck at its top (the page's header and tab
 *  strip, sticky before the log) and above the tab's dock (sticky over the scroll's end). */
export function visibleOf(col: HTMLElement | null): { top: number; bottom: number } | null {
  const sc = scrollerOf(col);
  if (!sc || !col) return null;
  const a = sc === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : sc.getBoundingClientRect();
  let top = a.top;
  // A sticky element before the log, or a child of one (the kit Tabs' sticky bar sits inside the Tabs root), stuck at the top.
  const stuck = (el: Element) => {
    const cs = getComputedStyle(el);
    if (cs.position !== 'sticky') return;
    const r = el.getBoundingClientRect();
    if (r.bottom > top && r.top <= a.top + (Number.parseFloat(cs.top) || 0) + 1) top = r.bottom;
  };
  for (let el: Element | null = col; el && el !== sc; el = el.parentElement) {
    for (let sib = el.previousElementSibling; sib; sib = sib.previousElementSibling) {
      stuck(sib);
      for (const kid of Array.from(sib.children)) stuck(kid);
    }
  }
  const dock = col.closest('[data-activity]')?.querySelector(':scope > [data-say-dock]');
  return { top, bottom: dock ? Math.min(a.bottom, dock.getBoundingClientRect().top) : a.bottom };
}

/** On a phone the page scrolls as one and the Activity tab's thread scrolls in its own box above the chat box
 *  (pane.module.css .thread). This gives the tab (`root`, the [data-activity] box) the height left on screen at the end
 *  of the page's scroll, under anything stuck at the top (the tab strip) and above the bottom bar, as `--chat-h`, so the
 *  chat box sits where the stuck dock sat; and opens the page at that end, as the one-scroll log did. Beside the list the
 *  pane sizes the tab itself (the property is unused there, and that scroll does not overflow). Returns the stop. */
export function fitThread(root: HTMLElement | null): (() => void) | undefined {
  const body = root?.parentElement;
  if (!root || !body) return undefined;
  const measure = () => {
    const sc = scrollerOf(body);
    if (!sc) return;
    const top = sc === document.scrollingElement ? 0 : sc.getBoundingClientRect().top;
    // What follows the tab to the scroll's end (the body's and page's end padding, the room kept for the bottom bar).
    const trailing = top - sc.scrollTop + sc.scrollHeight - root.getBoundingClientRect().bottom;
    let stuck = 0;
    const take = (el: Element) => {
      const cs = getComputedStyle(el);
      if (cs.position === 'sticky') stuck = Math.max(stuck, (Number.parseFloat(cs.top) || 0) + el.getBoundingClientRect().height);
    };
    for (let el: Element | null = body; el && el !== sc; el = el.parentElement) {
      for (let sib = el.previousElementSibling; sib; sib = sib.previousElementSibling) {
        take(sib);
        for (const kid of Array.from(sib.children)) take(kid);
      }
    }
    const gap = Number.parseFloat(getComputedStyle(body).paddingTop) || 0;
    const h = Math.floor(sc.clientHeight - trailing - stuck - gap);
    root.style.setProperty('--chat-h', `${Math.max(SHOW_GAP * 30, h)}px`);
  };
  measure();
  const sc = scrollerOf(body);
  if (sc && sc.scrollHeight > sc.clientHeight) sc.scrollTop = sc.scrollHeight - sc.clientHeight;
  const ro = typeof ResizeObserver === 'undefined' || !sc ? null : new ResizeObserver(measure);
  if (sc) ro?.observe(sc);
  window.addEventListener('resize', measure);
  return () => {
    ro?.disconnect();
    window.removeEventListener('resize', measure);
    root.style.removeProperty('--chat-h');
  };
}

/** A scroll event is the scroll of `sc` (the page's own scroll arrives with the document as its target). */
export const isScrollOf = (e: Event, sc: HTMLElement): boolean => (e.target === document ? document.scrollingElement : e.target) === sc;
/** Hears every scroll in the document (capture: scroll events do not bubble); returns the stop. */
export function onAnyScroll(on: (e: Event) => void): () => void {
  document.addEventListener('scroll', on, { capture: true, passive: true });
  return () => document.removeEventListener('scroll', on, { capture: true });
}
/** Calls `on` when the log column or its tab's dock changes size; returns the stop (nothing without ResizeObserver). */
export function observeLogResize(col: HTMLElement, on: () => void): (() => void) | undefined {
  if (typeof ResizeObserver === 'undefined') return undefined;
  const ro = new ResizeObserver(on);
  ro.observe(col);
  const dock = col.closest('[data-activity]')?.querySelector(':scope > [data-say-dock]');
  if (dock) ro.observe(dock);
  return () => ro.disconnect();
}

/** At the newest message, use the free space above the dock to reveal a byline
 * that the sticky tabs would split. Stay within the normal follow distance.
 * Never adjust a reader's own scroll, a board tile or the Load older anchor. */
export function toEnd(sc: HTMLElement, col?: HTMLElement | null) {
  scrollToEnd(sc);
  if (!sc.scrollTop || !col?.closest('[data-activity]')) return;
  const viewport = visibleOf(col);
  if (!viewport) return;
  const room = Math.min(FOLLOW_LINE, viewport.bottom - col.getBoundingClientRect().bottom);
  if (room <= 0) return;
  const rows = col.querySelector('ol')?.children;
  if (!rows) return;
  // Walk back only through what's on screen.
  for (let i = rows.length - 1; i >= 0; i--) {
    const el = rows[i];
    if (!el) continue;
    const row = el.getBoundingClientRect();
    if (row.bottom <= viewport.top) break;
    if (row.top >= viewport.top) continue;
    // If the whole row won't fit, reveal just the line crossing the tabs.
    // Limit its gap so we don't bring back half of the preceding heading.
    let clipped = viewport.top - row.top;
    let space = room;
    if (clipped > room) {
      clipped = 0;
      for (const part of el.children) {
        const line = part.getBoundingClientRect();
        if (line.bottom <= viewport.top) space = Math.min(space, viewport.top - line.bottom);
        else if (line.top < viewport.top) clipped = Math.max(clipped, viewport.top - line.top);
      }
    }
    if (clipped > 0 && clipped <= space) sc.scrollTop -= Math.min(Math.floor(space), clipped + SHOW_GAP);
    break;
  }
}
