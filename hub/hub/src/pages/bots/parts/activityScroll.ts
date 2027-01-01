// The Activity log's place in the page's one scroll (ActivityTab.tsx ActivityLog: the follow rule, Load older's anchor,
// Show and Jump to newest): which box scrolls it, what part of the screen it shows in, and the document-wide scroll and
// resize hearing. Moved out of ActivityTab.tsx so the terminal (activityScroll.term.ts) answers from its own Scroll.

import { answerEdge, cardPlace } from '@kit';
import type { MutableRefObject } from 'react';
import { FOLLOW_LINE, type HeadMove, headShown, type HeadShown, noteHeard, onEnd as scrollOnEnd, SHOW_GAP, toEnd as scrollToEnd, waitingIn } from './activityScroll.pure';
import { followsAfter, readerMovedUp, seenOf, type ScrollSeen } from './readerScroll';
export { cardSeen, FOLLOW_LINE, SHOW_GAP, atEnd, noteHeard, noteSeen, onEnd, waitingIn } from './activityScroll.pure';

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
 *  (data-log-top), not through React: it follows every scroll event, and no row is drawn again for it. A Board tile's log has no
 *  such head. A name of its own: with one the left menu's sheet also asks for ([data-head] > :not(…)), the browser styled the whole
 *  thread anew at each change. */
export function moveHead(col: HTMLElement | null, sc: HTMLElement | null, moved: HeadMove): void {
  const head = headOf(col);
  if (!col || !sc || !head) return;
  const was = HEAD[col.dataset.logTop ?? ''] ?? null;
  const next = headShown(was, { top: sc.scrollTop, room: head.offsetHeight, end: scrollOnEnd(sc) }, moved);
  if (next !== was) col.dataset.logTop = next;
}
/** How much of the thread's top the log's head stands over now (0: it does not show). */
export const headOver = (col: HTMLElement | null): number => (col?.dataset.logTop === 'in' && !headStays(col) ? headOf(col)?.offsetHeight ?? 0 : 0);
/** What it always takes there on a wide page, where it never goes (--stays, place/desk.module.css): visibleOf starts below it. */
const headStays = (col: HTMLElement | null): number => {
  const head = headOf(col);
  return head && getComputedStyle(head).getPropertyValue('--stays').trim() === '1' ? head.offsetHeight : 0;
};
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
  top += headStays(col);
  const dock = col.closest('[data-activity]')?.querySelector(':scope > [data-say-dock]');
  return { top, bottom: dock ? Math.min(a.bottom, dock.getBoundingClientRect().top) : a.bottom };
}
/** The Bot pane's scroll while the pane is low (pane.module.css: the tab then asks for a height of its own, and the pane scrolls
 *  as one around the thread); null in any other. */
export function lowPaneOf(col: HTMLElement | null): HTMLElement | null {
  const tab = col?.closest<HTMLElement>('[data-activity]') ?? null;
  return tab && Number.parseFloat(getComputedStyle(tab).minHeight) > 0 ? scrollerOf(tab) : null;
}
/** The part of the thread on screen: visibleOf, less what a low pane has scrolled away over its top. */
export function onScreenOf(col: HTMLElement | null): { top: number; bottom: number } | null {
  const v = visibleOf(col);
  const around = v && lowPaneOf(col) ? visibleOf(col?.closest<HTMLElement>('[data-activity]') ?? null) : null;
  return v && around ? { top: Math.max(v.top, around.top), bottom: v.bottom } : v;
}
/** The height that comes free when the dock's "Waiting for you" bar goes: the bar with the gap to the row under it (0: no bar).
 *  Jump to newest under it gets its hairline back then (JumpToNewest `rule`: the dock's gap and one line), so that much
 *  stays taken: counted as free, the bar went, came back for those 9 px, and went again without end.
 *  In a low pane the thread with a waiting card keeps its own height, bar or not: nothing comes free. */
export function barRoomOf(col: HTMLElement | null): number {
  if (lowPaneOf(col)) return 0;
  const bar = col?.closest('[data-activity]')?.querySelector(':scope > [data-say-dock] > [data-needs-bar]');
  const next = bar?.nextElementSibling;
  if (!bar?.parentElement || !next) return 0;
  const px = (v: string) => Number.parseFloat(v) || 0;
  const rule = next.matches('[data-jump-newest]') ? px(getComputedStyle(bar.parentElement).rowGap) + px(getComputedStyle(bar).borderBlockStartWidth) : 0;
  return Math.max(0, next.getBoundingClientRect().top - bar.getBoundingClientRect().top - rule);
}

/** The scroll place that shows the waiting card from its start, where the thread's end would cut it (kit cardPlace): what it
 *  asks is read before its buttons. Where only the line over its heading, or what follows "Allow once" and "Deny", would not fit,
 *  the question and its buttons stand there together. Null when the end shows the card whole, and with no card. */
export function cardStartIn(col: HTMLElement | null, sc: HTMLElement, card: HTMLElement | null): number | null {
  const v = card && visibleOf(col);
  if (!card || !v) return null;
  const b = card.getBoundingClientRect();
  const heading = card.querySelector('h3')?.getBoundingClientRect();
  return cardPlace({ top: sc.scrollTop + b.top - v.top, height: b.height, room: v.bottom - v.top, end: sc.scrollHeight - sc.clientHeight,
    answers: answerEdge(card, b.top), asked: heading && heading.top - b.top });
}

/** On a phone the page scrolls as one and the Activity tab's thread scrolls in its own box above the chat box
 *  (pane.module.css .thread). This gives the tab (`root`, the [data-activity] box) the height left on screen at the end
 *  of the page's scroll, under anything stuck at the top (the tab strip) and above the bottom bar, as `--chat-h`, so the
 *  chat box sits where the stuck dock sat; and opens the page at that end, as the one-scroll log did. Beside the list the
 *  pane sizes the tab itself (the property is unused there), and its scroll overflows only in a low pane, which scrolls as one
 *  like the phone's page and is opened at its end in the same way (with a waiting card, which fills that pane by itself, at the
 *  thread's top: the card is what the Bot was opened for). Returns the stop.
 *  A waiting card taller than what the chat box leaves of a phone's screen (`data-card-tall`, pane.module.css) gets the whole
 *  room as in a low pane, the chat box a scroll below, and the page opens at the thread's top, also when the card arrives while
 *  the page stands at its end: over the chat box there was room for "Allow once" and none for the command it allows. `cards` is
 *  filled with the call for a card that came, went or was asked for (Show). `fitted` is called right after each fit, with the
 *  new sizes laid out: the log goes to its newest content then, before the browser tells of the scroll. Two new sizes in one
 *  frame (the card's room given and taken back) left the thread far above its end, which read as the reader leaving it.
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
export function fitThread(root: HTMLElement | null, afterRoute?: (on: () => void, before?: () => void) => () => void, cards?: MutableRefObject<(() => void) | null>, fitted?: () => void): (() => void) | undefined {
  const body = root?.parentElement;
  if (!root || !body) return undefined;
  let opening = true;
  // Where this fit last left the scroll, the sizes it saw then, and the tab's own place in the scrolled content (`at`).
  let mine: { el: HTMLElement; top: number; height: number; client: number; at: number } | null = null;
  // What stands over the tab at the scroll's top (the stuck strip, the body's own space), as measured last.
  let above = 0;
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
    const end = s.scrollHeight - s.clientHeight;
    s.scrollTop = lowPaneOf(root) && root.querySelector('[data-card-end]') ? Math.min(end, Math.max(0, placeIn(s) - above)) : end;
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
  // The scrolled page's outermost box around the tab (watch, below).
  let content: HTMLElement | null = null;
  const measure = () => {
    const sc = scrollerOf(body);
    if (!sc) return;
    const top = sc === document.scrollingElement ? 0 : sc.getBoundingClientRect().top;
    // What follows the tab to the scroll's end (the body's and page's end padding, the room kept for the bottom bar).
    // A page lower than the screen (Focus mode's, whose slim line leaves nothing to scroll away) ends before the scroll box
    // does: the empty screen under it is the tab's to take.
    const pageEnd = sc.scrollHeight <= sc.clientHeight && content
      ? content.getBoundingClientRect().bottom + (Number.parseFloat(getComputedStyle(sc).paddingBottom) || 0)
      : top - sc.scrollTop + sc.scrollHeight;
    const trailing = pageEnd - root.getBoundingClientRect().bottom;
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
    above = stuck + gap;
    const h = Math.max(SHOW_GAP * 30, Math.floor(sc.clientHeight - trailing - above));
    // Both at once: cardOver reads the layout, and one with the new height and the old room gave the thread, for that moment, a
    // height it never keeps. The browser cut its scroll by it, which read as the reader leaving the end.
    const over = cardOver(h);
    root.style.setProperty('--chat-h', `${h}px`);
    root.toggleAttribute('data-card-tall', over);
  };
  // Where bars take room, the thread not yet fitted makes the page tall: its bar takes the page's end, and Safari's engine then
  // draws a bar for sideways too, though nothing is wider than the page. That one takes height, the page stays taller than what is
  // left, and each bar keeps the other for good. So the sideways bar is away while the tab gets its height, and until that is laid out.
  const measureBare = () => {
    const sc = scrollerOf(body);
    if (!sc || sc.clientHeight >= sc.offsetHeight || sc.scrollWidth <= sc.clientWidth || sc.scrollWidth > sc.offsetWidth) {
      measure();
      return;
    }
    // A border is no bar.
    const css = getComputedStyle(sc), px = (v: string) => Number.parseFloat(v) || 0;
    if (sc.offsetHeight - px(css.borderTopWidth) - px(css.borderBottomWidth) <= sc.clientHeight ||
        sc.scrollWidth > sc.offsetWidth - px(css.borderLeftWidth) - px(css.borderRightWidth)) {
      measure();
      return;
    }
    const was = sc.style.getPropertyValue('overflow-x'), rank = sc.style.getPropertyPriority('overflow-x');
    const top = sc.scrollTop;
    sc.style.setProperty('overflow-x', 'hidden', 'important');
    measure();
    sc.getBoundingClientRect();
    sc.style.setProperty('overflow-x', was, rank);
    // Without that bar the box was taller for a moment, which cuts the place of a page at its end.
    if (sc.scrollTop !== top) sc.scrollTop = top;
  };
  // Whether the waiting card is taller than the room (`h`, the tab's) less the chat box under it. Counted without the dock's
  // "Waiting for you" bar, which goes once the card is in view. Not while the person has begun to write: the chat box stays
  // where they write. Once the page has opened it holds while the card is there: that room coming and going would move the
  // card's buttons under a finger.
  const cardOver = (h: number): boolean => {
    const card = waitingIn(root.querySelector<HTMLElement>('[data-card-end]'));
    if (!card) return false;
    const was = root.hasAttribute('data-card-tall');
    const dock = root.querySelector<HTMLElement>(':scope > [data-say-dock]');
    const bar = dock?.querySelector<HTMLElement>(':scope > [data-needs-bar]');
    const barTakes = bar?.nextElementSibling ? bar.nextElementSibling.getBoundingClientRect().top - bar.getBoundingClientRect().top : 0;
    // The space between the thread and the dock is no room of the card's.
    const between = Number.parseFloat(getComputedStyle(root).rowGap) || SHOW_GAP;
    if (card.getBoundingClientRect().height + between <= h - ((dock?.getBoundingClientRect().height ?? 0) - barTakes)) return was && !opening;
    const box = dock?.querySelector('textarea');
    return was || !box || box !== document.activeElement || box.value.trim() === '';
  };
  const fit = () => {
    const was = root.hasAttribute('data-card-tall');
    measureBare();
    // The card just took the room: the page opens at it, unless the reader had moved the page away from its end.
    if (!was && root.hasAttribute('data-card-tall') && (!seen || seen.end || seen.at.height <= seen.at.client)) opening = true;
    toPageEnd();
    note();
    fitted?.();
  };
  // A reader who has the whole tab on screen (its box has nothing to scroll, or stands at its end) keeps the chat box there
  // when the same box gets too low to show the tab under the header, or another one scrolls it (a window made lower, a phone
  // turned): the tab opens at its end again. A new scroll starts at the header, the chat box under its edge.
  const keepEnd = (was: typeof seen) => {
    const s = scrollerOf(body);
    if (opening || !was || !s || s.scrollHeight <= s.clientHeight) return;
    // A low pane at its end: the chat box grew (a line more, the "Waiting for you" bar), and the tab with it. Still at the end.
    if (s === was.el && s.clientHeight === was.at.client && was.end && lowPaneOf(root) && !readerMovedUp(was.at, s, { input: readerMovedRecently })) {
      scrollToEnd(s);
      note();
      return;
    }
    const whole = was.at.height <= was.at.client;
    if (s === was.el ? !whole || s.clientHeight === was.at.client : !whole && !was.end) return;
    opening = true;
    fit();
  };
  // A new size: the reader's own move first, then the fit. The scroll may be another box by now (below).
  const answer = () => {
    const was = seen;
    watch();
    heed();
    fit();
    keepEnd(was);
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
    content = body;
    for (let el = body.parentElement; el && el !== sc; el = el.parentElement) {
      if (getComputedStyle(el).display !== 'contents') content = el;
    }
    ro?.observe(sc);
    ro?.observe(root);
    grown?.observe(content);
  };
  watch();
  fit();
  if (cards) cards.current = () => { heed(); fit(); };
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
    if (cards) cards.current = null;
    root.removeAttribute('data-card-tall');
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
let own = 0;
/** Moves the focus by the page's own doing (the waiting card, as a waiting Bot opens and for Show): not the reader's move. The room
 *  the thread gives a tall card changes in that same moment, and the clamp that follows would read as the reader leaving the end. */
export function ownFocus(move: () => void): void {
  own++;
  try { move(); } finally { own--; }
}
/** Only input that can scroll counts: the wheel, a finger dragging, a scrolling key outside a control, Tab, the focus
 *  arriving on something in the thread (a screen reader's move, Shift+Tab), a press on a scroll box itself (its scroll
 *  bar). Enter in the chat box and a tap on Send do not: the chat box changing height right after them moves the scroll, and
 *  that is not the reader leaving the end; nor does the focus coming back to the chat box, nor the page's own (ownFocus). */
const heardInput = (e: Event) => {
  if (e.type === 'keydown') {
    const key = (e as KeyboardEvent).key;
    if (!SCROLL_KEYS.has(key) || inControl(e.target, key)) return;
    // Tab among the chat box's own controls (the box, attach, Send) moves nothing in the thread; Shift+Tab out of it into
    // the thread is heard as the focus arriving there.
    if (key === 'Tab' && e.target instanceof Element && e.target.closest('[data-say-dock]') !== null) return;
  }
  if (e.type === 'focusin' && (own > 0 || !(e.target instanceof Element) || e.target.closest('[data-say-dock]') !== null)) return;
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
  // A short thread fills its box, so the column keeps its height while the rows in it grow.
  const rows = col.querySelector(':scope > ol');
  if (rows) ro.observe(rows);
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
