import { hostEnv } from '@core';
import { readPlace, restorePlace } from '../layouts/keepPlace';

/** How far outside the window a row is still drawn, in pixels. */
const NEAR = 200;

/** Words in there are being selected, or are: nothing may move under them. */
export function selectsIn(list: Element | null): boolean {
  // A terminal has no document to ask: reading it there throws.
  const range = list && hostEnv().browserPage === true && typeof document.getSelection === 'function' ? document.getSelection() : null;
  return !!range && !range.isCollapsed && range.rangeCount > 0 && range.getRangeAt(0).intersectsNode(list!);
}

/** The person goes to the end: words still selected further up hold the log no longer. */
export function letWordsGo(list: Element | null): void {
  if (!selectsIn(list)) return;
  document.getSelection()?.removeAllRanges();
  // At once: the browser tells of it only after the log has moved.
  list?.removeAttribute('data-selecting');
}

/** The newest rows, drawn in full at once when a transcript opens: more than a tall window shows. */
const FULL_AT_OPEN = 20;
/** A row skipped before it was ever laid out: its height is a guess (base.css) until it is drawn. */
const GUESSED = 'guessed';
/** The page comes to rest before the guessed heights are made real, this many rows in one quiet moment. */
const REST_MS = 600;
const MEASURED_AT_ONCE = 6;
/** A browser that is never quiet measures them all the same: until then its search, a screen reader and the Tab key do not reach them. */
const QUIET_AT_MOST_MS = 500;
/** How far above the window a guessed row is made real: several turns of the wheel before it comes in sight. */
const SOON = 1500;

/** Whether base.css skips far rows here (the same three questions), and the browser tells of its quiet moments and of rows that are
 *  still outside a box that scrolls (scrollMargin). */
const skipsFar = (): boolean => typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && typeof requestIdleCallback === 'function'
  && 'scrollMargin' in IntersectionObserver.prototype
  && CSS.supports('field-sizing', 'content') && CSS.supports('content-visibility', 'auto') && !CSS.supports('-moz-appearance', 'none');

/** The box the list scrolls in. */
function scrollBox(list: HTMLElement): HTMLElement | null {
  for (let p: HTMLElement | null = list; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
  return document.scrollingElement as HTMLElement | null;
}

/** Tells a log that its rows changed their heights and it was scrolled by so much for that: its own move, not its reader's. */
export type RowsMoved = (by: number, box: HTMLElement) => void;

/** Changes the heights of some rows while what one reads stays where it is on the screen (the logs switch the browser's own anchoring
 *  off). Held is the row in the middle of the box, or the nearest one below it that keeps its height: a row above it that was guessed
 *  too high or too low moves only what stands over it. */
function inPlace(list: HTMLElement, some: readonly Element[], change: () => void, moved?: RowsMoved): void {
  const box = scrollBox(list);
  if (!box) return change();
  const sight = box === document.scrollingElement ? { top: 0, bottom: box.clientHeight } : box.getBoundingClientRect();
  const middle = (sight.top + sight.bottom) / 2, changes = new Set(some);
  let held: Element | null = null;
  for (let row = list.lastElementChild; row; row = row.previousElementSibling) {
    const at = row.getBoundingClientRect();
    if (at.bottom <= at.top) continue;
    if (!changes.has(row)) held = row;
    if (at.top <= middle && held) break;
  }
  const top = held?.getBoundingClientRect().top, stood = box.scrollTop;
  change();
  if (held && top !== undefined) {
    const by = held.getBoundingClientRect().top - top;
    if (Math.abs(by) >= 0.5) box.scrollTop += by;
  }
  moved?.(box.scrollTop - stood, box);
}

/** Ref for a transcript. Observe only complete rows, never the cards and controls interleaved with them. */
export const chatRows = (list: HTMLElement | null) => watchRows(list);

/** The same for one that is known to open at its end: its far rows are skipped before they are laid out for the first time. Not for one
 *  that opens at a place further up: that place is counted from real heights. Made once per log; `moved` is told of each round. */
export const chatRowsAtEnd = (moved: RowsMoved) => (list: HTMLElement | null) => watchRows(list, moved);

function watchRows(list: HTMLElement | null, moved?: RowsMoved) {
  if (!list || typeof IntersectionObserver === 'undefined' || typeof ResizeObserver === 'undefined') return;
  const rows = new Set<Element>();
  const pending = new Set<Element>();
  const near = new Set<Element>();
  const guessed = () => Array.from(list.querySelectorAll(`:scope > [data-distant="${GUESSED}"]`));
  let width = 0;
  let frame = 0;
  let quiet = 0;
  let ended = false;
  let rest: number | undefined;
  const enable = () => {
    frame = 0;
    if (!width) return;
    for (const row of pending) {
      holds(row);
      row.setAttribute('data-distant', '');
    }
    pending.clear();
  };
  // A row with something open in it stays drawn (base.css). Told by a mark: a :has([aria-expanded]) there makes the browser style the
  // whole page anew whenever anything opens anywhere.
  const holds = (row: Element) => {
    row.toggleAttribute('data-holds-open', row.querySelector('[data-menu-open], [aria-expanded="true"]') !== null);
  };
  const opened = new MutationObserver((entries) => {
    for (const row of new Set(entries.map((x) => (x.target as Element).closest('[data-chat-row]')))) if (row && rows.has(row)) holds(row);
  });
  opened.observe(list, { subtree: true, attributes: true, attributeFilter: ['aria-expanded', 'data-menu-open'] });
  // Intersection reports come after layout. Wait until the next frame so auto has a real size to remember.
  const visibility = new IntersectionObserver((entries) => {
    const came: Element[] = [];
    for (const { target, isIntersecting } of entries) {
      if (!rows.has(target)) continue;
      const guess = target.getAttribute('data-distant') === GUESSED;
      if (isIntersecting) {
        near.add(target);
        pending.delete(target);
        if (guess) came.push(target);
        else target.removeAttribute('data-distant');
      } else {
        near.delete(target);
        if (!guess) pending.add(target);
      }
    }
    if (came.length) inPlace(list, came, () => { for (const row of came) row.removeAttribute('data-distant'); }, moved);
    if (pending.size && !frame) frame = requestAnimationFrame(enable);
  }, { rootMargin: `${NEAR}px` });

  // A guess becomes a real height while what one reads stays in its place. The row is drawn for one whole frame, for the browser to
  // remember the height, then skipped again.
  const makeReal = (some: readonly Element[], then?: () => void) => {
    inPlace(list, some, () => { for (const row of some) row.removeAttribute('data-distant'); }, moved);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (ended) return;
      for (const row of some) if (rows.has(row) && !near.has(row)) pending.add(row);
      if (pending.size && !frame) frame = requestAnimationFrame(enable);
      then?.();
    }));
  };
  // Those a reader could come to next, before they are in sight; then all others a few at a time, the newest first.
  const soon = moved && skipsFar() ? new IntersectionObserver((entries) => {
    const come = entries.filter((e) => e.isIntersecting && e.target.getAttribute('data-distant') === GUESSED).map((e) => e.target);
    if (come.length) makeReal(come);
  }, { rootMargin: `${SOON}px`, scrollMargin: `${SOON}px` } as IntersectionObserverInit) : null;
  const measureLater = () => {
    quiet = requestIdleCallback(() => {
      const some = guessed().slice(-MEASURED_AT_ONCE);
      if (!some.length) return;
      if (!width || selectsIn(list)) {
        rest = window.setTimeout(measureLater, REST_MS);
        return;
      }
      makeReal(some, measureLater);
    }, { timeout: QUIET_AT_MOST_MS });
  };

  const sync = () => {
    const older = new Set(Array.from(list.querySelectorAll(':scope > [data-chat-row]')).slice(0, -10));
    for (const row of rows) {
      if (older.has(row)) continue;
      visibility.unobserve(row);
      rows.delete(row);
      pending.delete(row);
      row.removeAttribute('data-distant');
    }
    for (const row of older) {
      if (rows.has(row)) continue;
      rows.add(row);
      visibility.observe(row);
    }
  };
  // Only the rows that are there at the opening: later ones are laid out first, as the place of what one reads is counted from them.
  if (soon) {
    const far = Array.from(list.querySelectorAll(':scope > [data-chat-row]')).slice(0, -FULL_AT_OPEN)
      .filter((row) => !row.matches('[data-writing], [data-waiting], :target, :focus-within'));
    for (const row of far) {
      row.setAttribute('data-distant', GUESSED);
      soon.observe(row);
    }
    if (far.length) rest = window.setTimeout(measureLater, REST_MS);
  }
  sync();
  const changes = new MutationObserver(sync);
  changes.observe(list, { childList: true });

  const size = new ResizeObserver((entries?: readonly ResizeObserverEntry[]) => {
    const next = entries?.[0]?.contentRect.width;
    if (next === undefined || next === width) return;
    const initial = width === 0;
    width = next;
    if (!rows.size) return;
    if (initial) {
      if (pending.size && !frame) frame = requestAnimationFrame(enable);
      return;
    }
    const box = list.closest<HTMLElement>('[role="log"], [data-activity]') ?? list;
    const place = readPlace(box);
    for (const row of rows) {
      if (!row.hasAttribute('data-distant')) continue;
      row.removeAttribute('data-distant');
      pending.add(row);
    }
    restorePlace(place);
    cancelAnimationFrame(frame);
    frame = width ? requestAnimationFrame(enable) : 0;
  });
  size.observe(list);

  // A selection can cross several rows, including ones scrolled out of view during a drag.
  const selection = () => {
    const selected = selectsIn(list);
    if (list.hasAttribute('data-selecting') === selected) return;
    const mark = () => { list.toggleAttribute('data-selecting', selected); };
    // It draws all rows at once (base.css): with guesses among them the words would move away under the pointer.
    const some = guessed();
    if (some.length) inPlace(list, some, mark, moved);
    else mark();
  };
  document.addEventListener('selectionchange', selection);
  return () => {
    document.removeEventListener('selectionchange', selection);
    changes.disconnect();
    opened.disconnect();
    size.disconnect();
    visibility.disconnect();
    soon?.disconnect();
    cancelAnimationFrame(frame);
    ended = true;
    window.clearTimeout(rest);
    if (quiet) cancelIdleCallback(quiet);
    list.removeAttribute('data-selecting');
    const clear = () => { for (const row of rows) for (const mark of ['data-distant', 'data-holds-open']) row.removeAttribute(mark); };
    // A list that stays on the screen keeps its place while the last guesses become real.
    const some = list.isConnected ? guessed() : [];
    if (some.length) inPlace(list, some, clear);
    else clear();
  };
}
