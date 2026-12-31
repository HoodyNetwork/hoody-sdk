// useNextCard: a request that takes the place of one just answered can look just like it: the same heading, its answers in the same
// spot. A press meant for the first one, or made before the person has seen that this is another one, must not answer it. So its
// answers stay closed, Deny and the keys too, until the card has stood still in sight for NEXT.ms: counted from when its answers can
// be seen, not from when it was drawn, and not while the page is still busy drawing or the card is moving. As long as that lasts the
// card carries `data-gate-next`, which is all its look hangs on (Conversation.module.css): it comes in, what it asks stands in a
// frame, its answers look closed. Look and lock are one thing: they end together.
// One rule for every place that draws the kit's card (a Bot's chat, an agent's chat, a task's card, a tile, the map, the bar). The
// first request there is as quick as ever. Web only: a terminal's card waits by itself (GateCard.term.tsx).
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { cardWentAt, onCardWent, seenBox, type Box, type CardFacts } from './useLatePress';

/** `busyMs`: a frame that took longer was seen at its end. `px`: how far it may move and still stand. `mostMs`: in sight this long it
 *  opens anyway, on a computer too slow to draw it at rest. */
export const NEXT = { ms: 1200, busyMs: 100, px: 8, mostMs: 4000 } as const;

const ANSWERS = '[data-gate-row], [data-gate-answers]';
const ANSWER = '[data-gate-row] button, [data-gate-answers] button, [data-allows]';

const meets = (a: Box, b: Box): boolean => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** `card`: the card's own element. `can`: it can be answered as things are. `facts`: what the card that comes after it needs to know
 *  (useLatePress); `open` is set here, once it can be answered and its lock is over. `onRefused`: a press ended, or a key, that did not count. */
export function useNextCard(card: RefObject<HTMLElement | null>, can: boolean, facts: RefObject<CardFacts>, onRefused: () => void): void {
  const told = useRef(onRefused);
  const able = useRef(can);
  /** Its lock began while its conversation was still opening: nobody has seen its answers yet, so they get their whole moment. */
  const again = useRef<(() => void) | null>(null);
  useLayoutEffect(() => { told.current = onRefused; able.current = can; });
  useLayoutEffect(() => {
    const el = card.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    let closed = false;
    let openedAt = Number.NEGATIVE_INFINITY;
    let frame = 0;
    /** The press being refused: the rest of it does nothing either. */
    let refused: Element | null = null;
    /** A key that was refused is still down: some browsers press the button only when it is let go. */
    let keyDown = false;
    let sight: IntersectionObserver | null = null;
    /** Since when the browser owes its report of what is in sight. */
    let silentSince = Number.POSITIVE_INFINITY;

    /** What can be seen of the answers; a card without any (they are still on their way) is looked at as a whole. */
    const box = (): Box | null => {
      const row = el.querySelector(ANSWERS) ?? el;
      const b = seenBox(row);
      const whole = row.getBoundingClientRect().height;
      const tall = Math.min(b.bottom, window.innerHeight) - Math.max(b.top, 0);
      return whole > 0 && tall >= Math.min(24, whole / 2) ? b : null;
    };
    const open = () => {
      closed = false;
      openedAt = performance.now();
      cancelAnimationFrame(frame);
      sight?.disconnect();
      sight = null;
      el.removeAttribute('data-gate-next');
      if (able.current) facts.current.open = true;
    };
    const watch = () => {
      let last = 0, since = 0, first = 0, top = 0, left = 0;
      const look = () => {
        const now = performance.now();
        if (now - silentSince >= NEXT.mostMs) { open(); return; }
        const b = document.visibilityState === 'hidden' ? null : box();
        if (!b) last = since = first = 0;
        else {
          first ||= now;
          // Drawn at its place in the frame before: from here on it is seen.
          if (!last || now - last > NEXT.busyMs || Math.abs(b.top - top) > NEXT.px || Math.abs(b.left - left) > NEXT.px) {
            since = now;
            top = b.top;
            left = b.left;
          }
          last = now;
          if (now - since >= NEXT.ms || now - first >= NEXT.mostMs) { open(); return; }
        }
        frame = requestAnimationFrame(look);
      };
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(look);
    };
    /** Closed from now on. `place`: where the other card stood; a card seen somewhere else did not take its place. */
    const close = (place: Box) => {
      again.current = able.current ? null : () => { close(place); };
      closed = true;
      silentSince = Number.POSITIVE_INFINITY;
      el.setAttribute('data-gate-next', '');
      sight?.disconnect();
      cancelAnimationFrame(frame);
      let judged = false, reported = false, drawn = 0;
      // Nothing is read while the card is out of sight, however long that is.
      sight = new IntersectionObserver((seen) => {
        reported = true;
        silentSince = Number.POSITIVE_INFINITY;
        const inSight = seen.at(-1)?.isIntersecting === true;
        if (!judged && inSight && !meets(seenBox(el), place)) { open(); return; }
        judged = true;
        if (inSight) watch();
        else cancelAnimationFrame(frame);
      });
      sight.observe(el);
      // A browser reports within the first frame it draws, in sight or not. One that does not is asked for the card's place instead, and
      // there the card opens after NEXT.mostMs whatever was found: it never stays closed for good.
      const heard = () => {
        if (reported || !closed) return;
        if (++drawn <= 3) { frame = requestAnimationFrame(heard); return; }
        if (box() && !meets(seenBox(el), place)) { open(); return; }
        silentSince = performance.now();
        watch();
      };
      frame = requestAnimationFrame(heard);
    };

    const went = cardWentAt(el, facts.current.request);
    if (went) close(went);
    // One that stood beside it and stays moves into its place.
    let moved = 0;
    const off = onCardWent(el, (place) => {
      cancelAnimationFrame(moved);
      moved = requestAnimationFrame(() => { if (meets(seenBox(el), place)) close(place); });
    });

    const answerOf = (e: Event): Element | null => (e.target instanceof Element ? e.target.closest(ANSWER) : null);
    /** Judged by the time of the press: a page that hung hears it late. */
    const early = (e: Event): boolean => closed || (e.isTrusted && e.timeStamp < openedAt);
    const stop = (e: Event) => {
      e.stopPropagation();
      if (e.type === 'mousedown' || e.type === 'click' || e.type === 'keydown' || e.type === 'keyup') e.preventDefault();
    };
    const press = (e: Event) => {
      const at = answerOf(e);
      if (e.type === 'pointerdown') refused = at && early(e) ? at : null;
      // A click with no press before it: a screen reader's.
      const none = e.type === 'click' && (e as MouseEvent).detail === 0 && (keyDown || early(e));
      if (!at || (at !== refused && !none)) return;
      stop(e);
      if (e.type !== 'click') return;
      refused = null;
      told.current();
    };
    const key = (e: KeyboardEvent) => {
      refused = null;
      // Held down since before the answers opened: still the refused press.
      keyDown = keyDown && e.repeat;
      if (!answerOf(e) || !(keyDown || early(e)) || e.ctrlKey || e.altKey || e.metaKey || !['Enter', ' ', 'y', 'Y', 'n', 'N'].includes(e.key)) return;
      keyDown = true;
      stop(e);
      told.current();
    };
    const keyUp = (e: KeyboardEvent) => {
      if (!keyDown) return;
      if (answerOf(e)) stop(e);
      // The click of this key, where there is one, comes right after it.
      setTimeout(() => { keyDown = false; }, 0);
    };
    const PRESS = ['pointerdown', 'mousedown', 'touchstart', 'pointerup', 'mouseup', 'touchend', 'click'] as const;
    for (const k of PRESS) el.addEventListener(k, press, { capture: true });
    el.addEventListener('keydown', key, { capture: true });
    el.addEventListener('keyup', keyUp, { capture: true });
    return () => {
      off();
      cancelAnimationFrame(moved);
      cancelAnimationFrame(frame);
      sight?.disconnect();
      el.removeAttribute('data-gate-next');
      for (const k of PRESS) el.removeEventListener(k, press, { capture: true });
      el.removeEventListener('keydown', key, { capture: true });
      el.removeEventListener('keyup', keyUp, { capture: true });
    };
  }, [card, facts]);
  // Can be answered now, and nothing holds it back: a card that goes from here on is one the next can follow.
  useLayoutEffect(() => {
    if (can) again.current?.();
    if (can && card.current && !card.current.hasAttribute('data-gate-next')) facts.current.open = true;
  }, [can, card, facts]);
}
