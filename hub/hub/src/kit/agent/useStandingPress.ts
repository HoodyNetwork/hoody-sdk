// useStandingPress: a pointer press on a choice that allows something (marked `data-allows`) counts only when that button
// has stood where it is, ready to be pressed, for a moment. A card moves when something around it comes or goes (the Waiting
// for you bar, a row of the dock, a notice, the browser coming back online), and one row is about one button high: a press
// aimed at Deny would land on Allow once. Deny itself and the keyboard are never held back.
// Judged by the time of the touch, from the places seen before: read when the card draws, when anything around it changes size,
// scrolls or ends its movement, never by a timer. A button that has just appeared, or can be pressed again only now, has not
// stood yet: it stands from when it is drawn, so a page that hangs before it draws does not let the moment pass unseen.
// Until a button that has just appeared, or just become ready, counts, it carries `data-standing` and looks as it does while it
// waits (Conversation.module.css): it never looks ready while a press on it does nothing. A refused press is told to the card,
// which says so. Only that look runs by a timer.
// Web only: the terminal card has its own guard (gateArm.ts).
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/** How long the button has to have stood, and by how much it may have moved in that time. No less than GATE_ARM.ms, the moment in
 *  which the host takes no answer to a request that took another's place: a button that looks ready is. */
export const STANDING = { ms: 600, px: 8 } as const;

interface Spot { left: number; top: number; since: number }

/** `root`: the element around the buttons. `onRefused`: a press ended that did not count. */
export function useStandingPress(root: RefObject<HTMLElement | null>, onRefused?: () => void): void {
  const spots = useRef(new WeakMap<Element, Spot>());
  const told = useRef(onRefused);
  useLayoutEffect(() => { told.current = onRefused; });
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Takes the waiting look off every button whose moment is over, and comes back for the others. */
  const ready = useCallback(() => {
    clearTimeout(wait.current);
    let left = Number.POSITIVE_INFINITY;
    for (const el of root.current?.querySelectorAll('[data-standing]') ?? []) {
      const since = spots.current.get(el)?.since;
      // Not drawn yet: the drawing calls this again.
      if (since === Number.POSITIVE_INFINITY) continue;
      const more = since === undefined ? 0 : STANDING.ms - (performance.now() - since);
      if (more <= 0) el.removeAttribute('data-standing');
      else left = Math.min(left, more);
    }
    if (left !== Number.POSITIVE_INFINITY) wait.current = setTimeout(ready, Math.ceil(left));
  }, [root]);
  const frame = useRef(0);
  /** `new`: only buttons just put in or just ready, which stand from the next frame on. `all`: buttons seen before are read again
   *  too. `frame`: all of them, as the page is drawn. */
  const look = useCallback((what: 'new' | 'all' | 'frame') => {
    const v = window.visualViewport;
    for (const el of root.current?.querySelectorAll('[data-allows]') ?? []) {
      // Under a dialog nobody could press it: uncovered, it stands from then on. (Under aria-hidden alone, an open list
      // beside it, it can be pressed as ever.)
      if (el.matches(':disabled, [aria-disabled="true"]') || el.closest('[inert]')) {
        spots.current.delete(el);
        el.removeAttribute('data-standing');
        continue;
      }
      const was = spots.current.get(el);
      if (was && what === 'new') continue;
      const r = el.getBoundingClientRect();
      // Its place on the glass: a zoomed page, or a phone's keyboard, moves the picture and not the box.
      const left = (r.left - (v?.offsetLeft ?? 0)) * (v?.scale ?? 1);
      const top = (r.top - (v?.offsetTop ?? 0)) * (v?.scale ?? 1);
      const undrawn = !was || was.since === Number.POSITIVE_INFINITY;
      if (undrawn || Math.abs(left - was.left) > STANDING.px || Math.abs(top - was.top) > STANDING.px) {
        spots.current.set(el, { left, top, since: undrawn && what !== 'frame' ? Number.POSITIVE_INFINITY : performance.now() });
        // Without a size there is no layout, and no press is refused there.
        if (undrawn && r.height > 0) el.setAttribute('data-standing', '');
      }
    }
    if (what === 'frame') ready();
  }, [root, ready]);
  // Known buttons are read in the next frame: a row that comes above the card moves it until the thread has scrolled back to its
  // end, which nobody sees.
  const slides = useRef(new WeakSet<Animation>());
  const lookSoon = useCallback(() => {
    look('new');
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      look('frame');
      // A log that follows its end slides its rows there by script (glide.ts), and such a slide tells the page nothing when it ends:
      // the place read on the way would be the last one known, and a press long after it would pass for one on a button that just moved.
      for (let el: Element | null = root.current; el; el = el.parentElement) {
        for (const slide of el.getAnimations?.() ?? []) {
          if (slide.playState !== 'running' || slides.current.has(slide)) continue;
          slides.current.add(slide);
          slide.finished.then(lookSoon, lookSoon);
        }
      }
    });
  }, [root, look]);
  // After every commit of the card: a button drawn, or ready again, stands from now on.
  useLayoutEffect(lookSoon);
  useEffect(() => {
    const box = root.current;
    if (!box) return undefined;
    // What moves the card changes the size of a box around it, scrolls one, slides it in, or is a tile let go.
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(lookSoon);
    // A dialog that opens or closes over the card.
    const covers = new MutationObserver(lookSoon);
    for (let el: Element | null = box; el; el = el.parentElement) {
      sizes?.observe(el);
      covers.observe(el, { attributes: true, attributeFilter: ['inert'] });
    }
    const glass = window.visualViewport;
    for (const k of ['scroll', 'resize'] as const) glass?.addEventListener(k, lookSoon);
    const MOVES = ['scroll', 'animationend', 'transitionend', 'pointerup'] as const;
    for (const k of MOVES) document.addEventListener(k, lookSoon, { capture: true, passive: true });
    window.addEventListener('resize', lookSoon);
    // The press being refused: nothing of it reaches the button, so it neither acts nor looks pressed.
    let refused: Element | null = null;
    const down = (e: PointerEvent) => {
      refused = null;
      const el = e.target instanceof Element ? e.target.closest('[data-allows]') : null;
      // Another mouse button presses nothing. A screen reader's press has no size: it names the button, not a place.
      if (!el || e.button !== 0 || (e.width === 0 && e.height === 0)) return;
      // It may have moved since the last look.
      look('all');
      const spot = spots.current.get(el);
      // The time of the touch, not of this call: a page that hung hears a touch late, aimed at what stood there before.
      // Disabled: the button's own affair. Without a size there is no layout (a test's document), so no place to judge.
      if (!spot || el.getBoundingClientRect().height === 0 || Math.min(e.timeStamp, performance.now()) - spot.since >= STANDING.ms) return;
      refused = el;
      e.stopPropagation();
    };
    const rest = (e: Event) => {
      if (!refused || !(e.target instanceof Node) || !refused.contains(e.target)) return;
      e.stopPropagation();
      // The browser would give it the keyboard, and the click is what a press ends in.
      if (e.type === 'mousedown' || e.type === 'click') e.preventDefault();
      if (e.type !== 'click') return;
      refused = null;
      told.current?.();
    };
    // The press ended elsewhere, became a scroll, or the keyboard goes on: nothing is refused any more.
    const over = (e: Event) => {
      if (e.type !== 'pointerup' || !(e.target instanceof Node) || !refused?.contains(e.target)) refused = null;
    };
    const REST = ['mousedown', 'pointerup', 'mouseup', 'touchstart', 'touchend', 'click'] as const;
    const OVER = ['pointerup', 'pointercancel', 'keydown'] as const;
    box.addEventListener('pointerdown', down, { capture: true });
    for (const k of REST) box.addEventListener(k, rest, { capture: true });
    for (const k of OVER) window.addEventListener(k, over, { capture: true });
    return () => {
      sizes?.disconnect();
      covers.disconnect();
      for (const k of ['scroll', 'resize'] as const) glass?.removeEventListener(k, lookSoon);
      cancelAnimationFrame(frame.current);
      clearTimeout(wait.current);
      for (const k of MOVES) document.removeEventListener(k, lookSoon, { capture: true });
      window.removeEventListener('resize', lookSoon);
      box.removeEventListener('pointerdown', down, { capture: true });
      for (const k of REST) box.removeEventListener(k, rest, { capture: true });
      for (const k of OVER) window.removeEventListener(k, over, { capture: true });
    };
  }, [root, look, lookSoon]);
}
