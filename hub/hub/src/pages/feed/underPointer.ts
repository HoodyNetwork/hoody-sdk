// After a press with the mouse the next card comes in under the pointer, which nobody has moved. The browser says then that the pointer
// is over that card's first answer, and it looked chosen before anybody had read it. So from a press on the area shows no mark under the
// pointer (`data-unmoved`, the stylesheets of Run and Desk), until the pointer itself has moved. A press without a movement still counts,
// and the ring of the keyboard is never hidden.
import { useEffect, type RefObject } from 'react';

/** A hand trembles by so much as it lets go of the button. */
const TREMBLE_PX = 3;

export function useUnderPointer(box: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    let from: { x: number; y: number } | null = null;
    const onUp = (e: PointerEvent): void => {
      if (e.pointerType !== 'mouse') return;
      from = { x: e.clientX, y: e.clientY };
      el.toggleAttribute('data-unmoved', true);
    };
    // The browser sends this one also when only the page has moved: the place of the pointer is the same then.
    const onMove = (e: PointerEvent): void => {
      if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) <= TREMBLE_PX) return;
      from = null;
      el.toggleAttribute('data-unmoved', false);
    };
    el.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointermove', onMove, { capture: true, passive: true });
    return () => {
      el.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointermove', onMove, true);
    };
  }, [box]);
}
