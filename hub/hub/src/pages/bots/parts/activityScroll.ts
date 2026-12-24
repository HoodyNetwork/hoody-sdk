// The Activity log's place in the page's one scroll (ActivityTab.tsx ActivityLog: the follow rule, Load older's anchor,
// Show and Jump to newest): which box scrolls it, what part of the screen it shows in, and the document-wide scroll and
// resize hearing. Moved out of ActivityTab.tsx so the terminal (activityScroll.term.ts) answers from its own Scroll.

import { FOLLOW_LINE, type HeadMove, headShown, type HeadShown, noteHeard, onEnd as scrollOnEnd, SHOW_GAP, toEnd as scrollToEnd } from './activityScroll.pure';
import { followsAfter, readerMovedUp, seenOf, type ScrollSeen } from './readerScroll';
export { cardSeen, FOLLOW_LINE, SHOW_GAP, atEnd, noteHeard, noteSeen, onEnd } from './activityScroll.pure';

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
const headOf = (col: HTMLElement | null) => col?.querySelector<HTMLElement>(':scope[data-reading] > [data-log-head]') ?? null;
const HEAD: Readonly<Record<string, HeadShown>> = { in: 'in', out: 'out', off: 'off' };
/** Shows or hides the log's head (pane.module.css .logHead, headShown) after the thread moved. Written straight on the column
 *  (data-head), not through React: it follows every scroll event, and no row is drawn again for it. A Board tile's log has no
 *  such head. */
export function moveHead(col: HTMLElement | null, sc: HTMLElement | null, moved: HeadMove): void {
  const head = headOf(col);
  if (!col || !sc || !head) return;
  const was = HEAD[col.dataset.head ?? ''] ?? null;
  const next = headShown(was, { top: sc.scrollTop, room: head.offsetHeight, end: scrollOnEnd(sc) }, moved);
  if (next !== was) col.dataset.head = next;
}
/** How much of the thread's top the log's head stands over now (0: it does not show). */
export const headOver = (col: HTMLElement | null): number => (col?.dataset.head === 'in' ? headOf(col)?.offsetHeight ?? 0 : 0);
/** Where the reader stands when they press the task filter further down the thread: the first of these rows they see below
 *  the head, and its place on screen. Rows go and come above it, and the reader stays at this one. Null at the thread's
 *  start, which stays its start. */
export function readingAt(col: HTMLElement | null, seqs: readonly number[]): { seq: number; top: number } | null {
  const v = visibleOf(col);
  const sc = scrollerOf(col);
  if (!v || !sc || sc.scrollTop <= (headOf(col)?.offsetHeight ?? 0)) return null;
  const from = v.top + headOver(col);
  for (const seq of seqs) {
    const r = col?.querySelector<HTMLElement>(`li[data-seq="${seq}"]`)?.getBoundingClientRect();
    if (r && r.bottom > from) return { seq, top: r.top };
  }
  return null;
}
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
/** The height that comes free when the dock's "Waiting for you" bar goes: the bar with the gap to the row under it (0: no bar).
 *  Jump to newest under it gets its hairline back then (JumpToNewest `rule`: the dock's gap and one line), so that much
 *  stays taken: counted as free, the bar went, came back for those 9 px, and went again without end. */
export function barRoomOf(col: HTMLElement | null): number {
  const bar = col?.closest('[data-activity]')?.querySelector(':scope > [data-say-dock] > [data-needs-bar]');
  const next = bar?.nextElementSibling;
  if (!bar?.parentElement || !next) return 0;
  const px = (v: string) => Number.parseFloat(v) || 0;
  const rule = next.matches('[data-activity-line]') ? 0 : px(getComputedStyle(bar.parentElement).rowGap) + px(getComputedStyle(bar).borderBlockStartWidth);
  return Math.max(0, next.getBoundingClientRect().top - bar.getBoundingClientRect().top - rule);
}

/** On a phone the page scrolls as one and the Activity tab's thread scrolls in its own box above the chat box
 *  (pane.module.css .thread). This gives the tab (`root`, the [data-activity] box) the height left on screen at the end
 *  of the page's scroll, under anything stuck at the top (the tab strip) and above the bottom bar, as `--chat-h`, so the
 *  chat box sits where the stuck dock sat; and opens the page at that end, as the one-scroll log did. Beside the list the
 *  pane sizes the tab itself (the property is unused there, and that scroll does not overflow). Returns the stop.
 *  The page reaches that end only once the tab has its height and the thread its rows, after the tab mounts: until the
 *  reader moves the page (a touch, a press, the wheel, a key), each new size opens it at the end again. Opened at its
 *  start, the thread's box ran on under the bottom bar and its last rows (a waiting card's Deny) were under the bar.
 *  A new width of the window (a rotation, a window made narrower) ends the opening too: from then on a size change only
 *  measures, as before, so the reader's place across a layout change is theirs (activity.scroll.spec.ts "scrolled up
 *  after a resize"). A new height alone (a phone's address bar showing or hiding) does not.
 *  A reader who moves without a touch, a press, the wheel or a key ends it as well: a move of the scroll this fit did not
 *  make while no size changed (a screen reader's swipe, a scrollbar dragged, find in page). A move that comes with a new
 *  size (a clamp, the end moving) is the layout's, and the fit answers it at once. Focus arriving in the tab does not end
 *  it (the page's own focus on a waiting card, or a reader's): the whole tab is on screen at the page's end.
 *  Opened or not, a page that stands at its end stays there when something above the tab grows (the notice that the Bot could
 *  not be refreshed): it pushed the chat box under the bottom bar. A reader who moved up is left where they are
 *  (readerScroll.ts), and so is one whose screen changed its size.
 *  The router puts its kept place back on the page's own scroll after a new address renders (app/pageRouter.tsx
 *  scrollRestoration): the place of the Bot read before. `afterRoute` (kit useRouteRendered) calls back right after that
 *  move and before its scroll event, so an opening still on is fitted again and the move is never read as the reader's.
 *  A reader's own move whose scroll event has not come yet is looked for first, before the router moves anything and before
 *  a new size is answered (strayed, below). */
export function fitThread(root: HTMLElement | null, afterRoute?: (on: () => void, before?: () => void) => () => void): (() => void) | undefined {
  const body = root?.parentElement;
  if (!root || !body) return undefined;
  let opening = true;
  // Where this fit last left the scroll, the sizes it saw then, and the tab's own place in the scrolled content (`at`).
  let mine: { el: HTMLElement; top: number; height: number; client: number; at: number } | null = null;
  let settled = false;
  let stopped = false;
  const placeIn = (s: HTMLElement) => root.getBoundingClientRect().top - (s === document.scrollingElement ? 0 : s.getBoundingClientRect().top) + s.scrollTop;
  // The scroll as last seen, and whether it stood at its end then, as the reader left it.
  let seen: { el: HTMLElement; at: ScrollSeen; end: boolean } | null = null;
  const note = () => {
    const s = scrollerOf(body);
    seen = s && { el: s, at: seenOf(s), end: s.scrollHeight > s.clientHeight && scrollOnEnd(s) };
  };
  const toPageEnd = () => {
    const s = scrollerOf(body);
    if (!opening || !s) return;
    // The whole page fits: it has no end to keep, and the place kept before is no longer one a reader could have left.
    if (s.scrollHeight <= s.clientHeight) {
      mine = null;
      return;
    }
    s.scrollTop = s.scrollHeight - s.clientHeight;
    mine = { el: s, top: s.scrollTop, height: s.scrollHeight, client: s.clientHeight, at: placeIn(s) };
  };
  // The reader moved the page up (readerScroll.ts, the one rule): from where this fit left it, or from where the browser's
  // scroll anchoring moved it with the tab.
  const strayed = () => !!mine && readerMovedUp(mine, mine.el, { shift: placeIn(mine.el) - mine.at });
  const heed = () => {
    if (opening && settled && strayed()) opening = false;
  };
  const moved = () => { opening = false; };
  // Focus arriving in the tab (the waiting card's first control, which the page focuses as a waiting Bot opens; a screen
  // reader's or a link reached by Tab) keeps the opening: at the page's end the whole tab is on screen, so the fit never
  // takes the focus away, and fitting first leaves the focus's own scroll nothing to move. Focus outside the tab (the
  // shell's own focus on a route) is not the reader's either; a reader who goes above the tab moves the page (below).
  const focused = (e: Event) => {
    if (opening && e.target instanceof Node && root.contains(e.target)) fit();
  };
  const scrolled = (e: Event) => {
    if (seen && isScrollOf(e, seen.el)) {
      const end = followsAfter(seen.end, seen.at, seen.el, readerMovedRecently);
      // noteHeard: a slow drag up, a pixel at a time, adds up to a move of the reader's.
      const at = { current: seen.at };
      noteHeard(at, seen.el);
      seen = { el: seen.el, at: at.current, end };
    }
    if (!opening || !mine || !isScrollOf(e, mine.el)) return;
    const s = mine.el;
    // A move that comes with a new size is the layout's, when the layout explains it: answer it now, which also takes the
    // new sizes as this fit's own.
    if (s.scrollHeight !== mine.height || s.clientHeight !== mine.client) {
      answer();
      return;
    }
    if (Math.abs(s.scrollTop - mine.top) > 1) opening = false;
  };
  const INPUT = ['pointerdown', 'touchstart', 'wheel', 'keydown'] as const;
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
  const fit = () => {
    measure();
    toPageEnd();
    note();
  };
  // A new size: the reader's own move first, then the fit. The scroll may be another box by now (below).
  const answer = () => {
    watch();
    heed();
    fit();
  };
  // The scroll box's own size (the screen) and the tab's (its height set, its rows drawn).
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(answer);
  // The scroll's content, for what grows above the tab (the alert band, the Bot's header, the notice that the Bot could not
  // be refreshed): that moves the page's end with no size change of the two above, and a browser without scroll anchoring
  // sends no scroll event for it. A page that stood at its end is held there, opening or not, unless the reader moved it up
  // since (their scroll event may still be on its way) or the screen changed its size too.
  // An observer of its own that only moves the scroll: measuring here could resize the tab, and so this content, inside
  // its own observation (the browser's "ResizeObserver loop" error); the tab's height does not depend on what is above it.
  // The outermost box around the tab: the shell's page slot is display: contents, which has no box and is never observed to
  // change.
  const grown = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    const was = seen;
    heed();
    if (was?.end && was.el === scrollerOf(body) && was.el.clientHeight === was.at.client && !readerMovedUp(was.at, was.el, { input: readerMovedRecently })) scrollToEnd(was.el);
    toPageEnd();
    note();
  });
  // Observes the box that scrolls the tab now. The layout can hand the scroll to another one with the window's width as it
  // was (the pane crosses the phone's width as Ask opens beside it): the opening goes on there.
  let sc: HTMLElement | null = null;
  const watch = () => {
    const now = scrollerOf(body);
    if (now === sc) return;
    sc = now;
    mine = null;
    ro?.disconnect();
    grown?.disconnect();
    if (!sc) return;
    let content: HTMLElement = body;
    for (let el = body.parentElement; el && el !== sc; el = el.parentElement) {
      if (getComputedStyle(el).display !== 'contents') content = el;
    }
    ro?.observe(sc);
    ro?.observe(root);
    grown?.observe(content);
  };
  watch();
  fit();
  // The shell puts a page's kept place back as the page is drawn, in the same commit and after this (shell/pageHost.tsx
  // useScrollPlaces): no reader's move. The fit has the last word once the commit is done; from then on a stray place is
  // the reader's.
  queueMicrotask(() => {
    if (stopped) return;
    if (opening) fit();
    settled = true;
  });
  const stopRoute = afterRoute?.(() => { if (opening) fit(); }, heed);
  // The window's resize steps run before the frame's resize observations: a new width ends the opening before the
  // observer above would fit the page to its end.
  let width = window.innerWidth;
  const resized = () => {
    if (window.innerWidth !== width) {
      width = window.innerWidth;
      opening = false;
    }
    answer();
  };
  window.addEventListener('resize', resized);
  for (const e of INPUT) window.addEventListener(e, moved, { capture: true, passive: true });
  window.addEventListener('focusin', focused, { capture: true, passive: true });
  const stopScroll = onAnyScroll(scrolled);
  return () => {
    stopped = true;
    ro?.disconnect();
    grown?.disconnect();
    stopRoute?.();
    window.removeEventListener('resize', resized);
    for (const e of INPUT) window.removeEventListener(e, moved, { capture: true });
    window.removeEventListener('focusin', focused, { capture: true });
    stopScroll();
    root.style.removeProperty('--chat-h');
  };
}

/** How long after the reader's own scrolling input a move of the log's scroll counts as theirs. */
export const READER_INPUT_MS = 1000;
let inputAt = Number.NEGATIVE_INFINITY;
let hearing = 0;
// Tab moves the focus, and the browser scrolls the focused control into view: a reader's move too.
const SCROLL_KEYS = new Set(['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End', ' ', 'Tab']);
/** A key pressed here acts on the control (types, moves a caret or a choice), never scrolls the page. A button takes only
 *  Space (it presses); its arrows and Page keys scroll the page as anywhere else. */
const inControl = (el: EventTarget | null, key: string): boolean =>
  key !== 'Tab' &&
  el instanceof Element &&
  el.closest(`input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"], [role="slider"], [role="listbox"], [role="menu"]${key === ' ' ? ', button' : ''}`) !== null;
/** Only input that can scroll counts: the wheel, a finger dragging, a scrolling key outside a control, Tab, the focus
 *  arriving on something in the thread (a screen reader's move, Shift+Tab), a press on a scroll box itself (its scroll
 *  bar). Enter in the chat box and a tap on Send do not: the chat box changing height right after them moves the scroll, and
 *  that is not the reader leaving the end; nor does the focus coming back to the chat box. */
const heardInput = (e: Event) => {
  if (e.type === 'keydown') {
    const key = (e as KeyboardEvent).key;
    if (!SCROLL_KEYS.has(key) || inControl(e.target, key)) return;
    // Tab among the chat box's own controls (the box, attach, Send) moves nothing in the thread; Shift+Tab out of it into
    // the thread is heard as the focus arriving there.
    if (key === 'Tab' && e.target instanceof Element && e.target.closest('[data-say-dock]') !== null) return;
  }
  if (e.type === 'focusin' && (!(e.target instanceof Element) || e.target.closest('[data-say-dock]') !== null)) return;
  if (e.type === 'pointerdown') {
    const el = e.target;
    if (!(el instanceof Element) || (el !== document.documentElement && !/(auto|scroll)/.test(getComputedStyle(el).overflowY))) return;
  }
  inputAt = performance.now();
};
const READER_INPUT = ['pointerdown', 'touchmove', 'wheel', 'keydown', 'focusin'] as const;
/** Hears the reader's scrolling input while a log is drawn (one set of listeners however many logs ask); returns the stop. */
export function hearReaderInput(): () => void {
  if (hearing++ === 0) for (const e of READER_INPUT) window.addEventListener(e, heardInput, { capture: true, passive: true });
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (--hearing === 0) for (const e of READER_INPUT) window.removeEventListener(e, heardInput, { capture: true });
  };
}
/** Whether a move of the log's scroll now can be the reader's: their input came within READER_INPUT_MS. Measured on a
 *  phone (390 px): the chat box changing height at Send shrank the thread's box, the browser clamped its scroll up by a
 *  few dozen px, and that clamp read as the reader leaving the end, so 5 of 6 sends were not followed. */
export const readerMovedRecently = (): boolean => performance.now() - inputAt < READER_INPUT_MS;

/** A scroll event is the scroll of `sc` (the page's own scroll arrives with the document as its target). */
export const isScrollOf = (e: Event, sc: HTMLElement): boolean => (e.target === document ? document.scrollingElement : e.target) === sc;
/** Hears every scroll in the document (capture: scroll events do not bubble); returns the stop. */
export function onAnyScroll(on: (e: Event) => void): () => void {
  document.addEventListener('scroll', on, { capture: true, passive: true });
  return () => document.removeEventListener('scroll', on, { capture: true });
}
/** Calls `on` when the log column, its tab's dock or the box it scrolls in changes size; returns the stop (nothing without
 *  ResizeObserver). The box: a thread opened with its rows already read (a Bot switched back to) is drawn before its box
 *  has its height (on a phone the tab's --chat-h, which fitThread sets after the log's first effects), so the log's first
 *  move to the end finds nothing to scroll; the box made shorter after it, with nothing else changing size, left the
 *  thread at its start (the reader at the end follows a box that shrinks, as they follow rows that grow). */
export function observeLogResize(col: HTMLElement, on: () => void): (() => void) | undefined {
  if (typeof ResizeObserver === 'undefined') return undefined;
  const ro = new ResizeObserver(on);
  ro.observe(col);
  const dock = col.closest('[data-activity]')?.querySelector(':scope > [data-say-dock]');
  if (dock) ro.observe(dock);
  // The page's own scroll is not observed: the window's size is its box, and a new size of it is the browser's resize.
  // Only the Activity tab's thread (inside [data-activity]): the Board tile's log keeps live's rule (its box not observed).
  const box = col.closest('[data-activity]') ? scrollerOf(col) : null;
  if (box && box !== document.scrollingElement) ro.observe(box);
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
  const rows = col.querySelector('ol')?.children;
  if (!rows) return;
  // The last message's Copy reaches out under the column (its press area is taller than its icon): that strip is not free.
  const copy = rows[rows.length - 1]?.querySelector('[data-message-copy] button')?.getBoundingClientRect();
  const foot = Math.max(col.getBoundingClientRect().bottom, copy?.bottom ?? Number.NEGATIVE_INFINITY);
  const room = Math.min(FOLLOW_LINE, viewport.bottom - foot);
  if (room <= 0) return;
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
