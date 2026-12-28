// useLatePress: a press by finger or mouse that was meant for a card that asks never presses what comes after it. When the card goes
// (answered here or elsewhere), what stood around it moves under the finger: a link, "Start", a running program. The second tap of a
// double tap would press that. One rule for every place that draws such a card (Home, a Bot's page, a chat, a task's drawer, a tile):
//   - Where a card stood on the screen, no press counts for LATE_MS after it went, wherever the page has moved since. Taps that go on
//     faster than AGAIN_MS belong together: none of them counts, up to MOST_MS. A person who sees what is there now and means it needs
//     longer than that, so their tap counts.
//   - A press that began on a card counts only on that card: when two taps arrive together, the card goes between the touch and its click.
//   - The next card takes a press at once: what would send an answer there has its own guard (useGateArm, useStandingPress), and a field
//     or a choice sends nothing.
// A program or website in a frame hears its presses itself, so frames standing there take none in that time (base.css).
// Not touched: keys and screen readers, scrolling, what lies over the page, other pages, and the page after a press that itself took the
// card away from outside it (another tab, another Bot). No element is laid over anything. Judged by the time of the touch: a page that
// hung hears it late. Web only: a terminal has one card and its own guard (gateArm.ts).
import { useLayoutEffect, type RefObject } from 'react';

/** `LATE_MS` as long as the next card holds an early answer back (GATE_ARM). `BESIDE_MS`: how long after a press beside it a card that
 *  goes is taken to go because of it. `SEEN_MS`: a card gone sooner than that was never aimed at (a page that loads can build it twice). */
const LATE_MS = 600, AGAIN_MS = 500, MOST_MS = 1500, BESIDE_MS = 1000, SEEN_MS = 100;
const PRESS = ['pointerdown', 'mousedown', 'click', 'auxclick', 'dblclick'] as const;
/** What a card stands in: nothing outside it is ever held back. */
const ROOT = '[data-hub-page], [data-hub-dock], [role="dialog"]';

interface Box { left: number; right: number; top: number; bottom: number }
/** Where a card stood when it went, and until when no press counts there. */
interface Gone extends Box { root: Element; since: number; until: number }

let gone: Gone[] = [];
/** The cards there are now. */
const cards = new Set<Element>();
/** The last press: when and in what it began, and the card it began on. */
let last: { at: number; root: Element; card: Element | undefined } | null = null;
/** The press going on is held back. */
let held = false;
let listening = false;

const rootOf = (el: Element): Element => el.closest(ROOT) ?? document.body;
const cardOf = (el: Element): Element | undefined => [...cards].find((c) => c.contains(el));

/** The part of the card that could be seen: what a scrolling box around it cuts off was never under a finger. */
function seenBox(el: Element, root: Element): Box {
  const { left, right, top, bottom } = el.getBoundingClientRect();
  const box = { left, right, top, bottom };
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowY)) {
      const r = p.getBoundingClientRect();
      box.top = Math.max(box.top, r.top);
      box.bottom = Math.min(box.bottom, r.bottom);
    }
    if (p === root) break;
  }
  return box;
}

function isLate(e: MouseEvent, target: Element, at: number): boolean {
  if (cardOf(target)) return false;
  const root = rootOf(target);
  const here = gone.filter((g) => g.root === root && at < g.until && e.clientX > g.left && e.clientX < g.right && e.clientY > g.top && e.clientY < g.bottom);
  for (const g of here) g.until = Math.max(g.until, Math.min(at + AGAIN_MS, g.since + MOST_MS));
  return here.length > 0;
}

function onPress(e: MouseEvent): void {
  if (!(e.target instanceof Element)) return;
  if (e.type === 'pointerdown') {
    const now = performance.now();
    const at = e.isTrusted ? Math.min(e.timeStamp, now) : now;
    held = isLate(e, e.target, at);
    last = { at, root: rootOf(e.target), card: cardOf(e.target) };
    if (held) e.stopPropagation();
    return;
  }
  // A click by a key or a screen reader has no count: it names its button, not a place.
  if (e.type === 'click' && e.detail === 0) return;
  if (!held && (!last?.card || last.card.contains(e.target))) return;
  e.preventDefault();
  e.stopPropagation();
}

/** Frames that stand where a card just stood take no press until that moment is over. */
function holdFrames(): void {
  const now = performance.now();
  gone = gone.filter((g) => now < g.until);
  for (const frame of document.querySelectorAll('iframe')) {
    const r = frame.getBoundingClientRect();
    frame.toggleAttribute('data-late-press', gone.some((g) => g.root === rootOf(frame) && g.left < r.right && g.right > r.left && g.top < r.bottom && g.bottom > r.top));
  }
  if (gone.length > 0) requestAnimationFrame(holdFrames);
}

/** For the card itself: `ref` is its element, there as long as the card is. */
export function useLatePress(ref: RefObject<Element | null>): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (!listening) for (const type of PRESS) window.addEventListener(type, onPress, true);
    listening = true;
    const root = rootOf(el);
    cards.add(el);
    const came = performance.now();
    return () => {
      cards.delete(el);
      const since = performance.now();
      if (since - came < SEEN_MS) return;
      if (last?.root === root && last.card !== el && since >= last.at && since < last.at + BESIDE_MS) return;
      if (gone.length === 0) requestAnimationFrame(holdFrames);
      // Still in the page: its place is read before the page closes up.
      gone.push({ ...seenBox(el, root), root, since, until: since + LATE_MS });
    };
  }, [ref]);
}
