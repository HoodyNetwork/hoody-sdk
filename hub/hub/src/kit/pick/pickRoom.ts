// Where the window of a field opens, and how tall it may be. It never covers the top bar. A list that wants a certain height gets it:
// under the field, else above it, else beside it on the side with more room; only where none of them is large enough does it get less.
import { type RefObject, useLayoutEffect, useState } from 'react';
import { hubFrame } from '../hubFrame';

/** Between the field and its window, and between the window and the edge of the page (PickShell gives both to the popover). */
export const PICK_OFFSET = 8;
export const PICK_EDGE = 12;
const WIDE = 640;

export interface PickPlace {
  placement: 'bottom start' | 'top start' | 'left top' | 'right top';
  maxHeight: number;
  /** Beside the field: how far its upper edge stands from the field's. */
  shift?: number;
  /** Decided here: the popover does not turn it round by its own reckoning. */
  fixed: boolean;
}
interface Box { top: number; bottom: number; left: number; right: number }

/** `bar`: where the top bar ends. `tall`: the height the list wants; without it the window turns round by itself where it must. */
export function pickPlace(field: Box, view: { width: number; height: number }, bar: number, tall: number | undefined): PickPlace {
  const under = view.height - field.bottom - PICK_OFFSET - PICK_EDGE;
  const over = field.top - PICK_OFFSET - Math.max(PICK_EDGE, bar);
  const most = Math.max(under, over, 0);
  // It may only turn round to the larger side: the popover's own reckoning counts the bar as room.
  if (tall === undefined) return { placement: 'bottom start', maxHeight: most, fixed: under >= over };
  if (under >= tall) return { placement: 'bottom start', maxHeight: under, fixed: true };
  if (over >= tall) return { placement: 'top start', maxHeight: over, fixed: true };
  const left = field.left - PICK_OFFSET - PICK_EDGE, right = view.width - field.right - PICK_OFFSET - PICK_EDGE;
  const beside = view.height - bar - 2 * PICK_EDGE;
  if (Math.max(left, right) >= WIDE && beside > most) {
    // Its upper edge stands where the whole list has room below it, also while the list is still short.
    const top = Math.max(bar + PICK_EDGE, Math.min(field.top, view.height - PICK_EDGE - tall));
    return { placement: right > left ? 'right top' : 'left top', maxHeight: beside, shift: top - field.top, fixed: true };
  }
  return { placement: over > under ? 'top start' : 'bottom start', maxHeight: most, fixed: true };
}

const px = (style: CSSStyleDeclaration, name: string): number => Number.parseFloat(style.getPropertyValue(name)) || 0;

/** The place, decided as the window opens and again when the page changes its size, never because the list was read meanwhile. */
export function usePickPlace(field: RefObject<HTMLElement | null>, isOpen: boolean, tall: number | undefined): PickPlace | null {
  const [place, setPlace] = useState<PickPlace | null>(null);
  const [wish, setWish] = useState(tall);
  if (!isOpen && wish !== tall) setWish(tall);
  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    const look = () => {
      const el = field.current;
      if (!el) return;
      const style = getComputedStyle(el);
      const { left: side, width } = hubFrame();
      const { top, bottom, left, right } = el.getBoundingClientRect();
      setPlace(pickPlace({ top, bottom, left: left - side, right: right - side }, { width, height: window.innerHeight },px(style, '--shell-notice-h') + px(style, '--topbar-h'), wish));
    };
    look();
    window.addEventListener('resize', look);
    return () => window.removeEventListener('resize', look);
  }, [field, isOpen, wish]);
  return place;
}
