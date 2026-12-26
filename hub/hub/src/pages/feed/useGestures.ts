// The browser's side of gestures.ts: a finger and a wheel on the card's element become one move each.
// It never presses anything: `swiped()` tells the card's own buttons to stay quiet when the finger moved over them.
import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { NOT_A_TAP_PX, WHEEL_START, swipeMove, wheelMove, type Move } from './gestures';

/** A press the browser still reports after a swipe comes within this time. */
const AFTER_SWIPE_MS = 350;

/** Whether something between the target and the card can itself scroll that way (a long text on a small screen). */
function scrolls(from: EventTarget | null, card: HTMLElement, dy: number): boolean {
  for (let el = from instanceof Element ? from : null; el && el !== card; el = el.parentElement) {
    if (el.scrollHeight <= el.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
    if (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
  }
  return false;
}

export function useGestures(ref: RefObject<HTMLElement | null>, onMove: (m: Move) => void): { swiped: () => boolean } {
  const latest = useRef(onMove);
  latest.current = onMove;
  const quietUntil = useRef(0);
  const moving = useRef(false);

  useEffect(() => {
    const card = ref.current;
    if (!card) return undefined;
    let wheel = WHEEL_START;
    let from: { id: number; x: number; y: number; t: number; target: EventTarget | null } | null = null;

    const onWheel = (e: WheelEvent): void => {
      // With Ctrl it is the browser's zoom.
      if (e.ctrlKey || e.deltaY === 0 || scrolls(e.target, card, e.deltaY)) return;
      e.preventDefault();
      const r = wheelMove(wheel, { deltaY: e.deltaY, deltaMode: e.deltaMode, t: e.timeStamp });
      wheel = r.state;
      if (r.move) latest.current(r.move);
    };
    const onDown = (e: PointerEvent): void => {
      moving.current = false;
      if (e.pointerType === 'mouse' || !e.isPrimary) return;
      from = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, target: e.target };
    };
    const onPointerMove = (e: PointerEvent): void => {
      if (from?.id === e.pointerId && Math.hypot(e.clientX - from.x, e.clientY - from.y) > NOT_A_TAP_PX) moving.current = true;
    };
    const onUp = (e: PointerEvent): void => {
      const start = from;
      if (start?.id !== e.pointerId) return;
      from = null;
      if (moving.current) quietUntil.current = performance.now() + AFTER_SWIPE_MS;
      // Only until the finger's own click has passed: a key pressed later is a press again.
      moving.current = false;
      const dy = e.clientY - start.y;
      if (scrolls(start.target, card, -dy)) return;
      const move = swipeMove({ dx: e.clientX - start.x, dy, ms: e.timeStamp - start.t, height: card.clientHeight });
      if (move) latest.current(move);
    };
    const onCancel = (): void => {
      from = null;
      moving.current = false;
    };
    // Not passive: the page behind must not scroll along.
    card.addEventListener('wheel', onWheel, { passive: false });
    // On the way down: a press that comes too early goes no further (still.ts), a swipe that begins there does.
    card.addEventListener('pointerdown', onDown, true);
    card.addEventListener('pointermove', onPointerMove);
    card.addEventListener('pointerup', onUp);
    card.addEventListener('pointercancel', onCancel);
    return () => {
      card.removeEventListener('wheel', onWheel);
      card.removeEventListener('pointerdown', onDown, true);
      card.removeEventListener('pointermove', onPointerMove);
      card.removeEventListener('pointerup', onUp);
      card.removeEventListener('pointercancel', onCancel);
    };
  }, [ref]);

  const swiped = useCallback(() => moving.current || performance.now() < quietUntil.current, []);
  return { swiped };
}
