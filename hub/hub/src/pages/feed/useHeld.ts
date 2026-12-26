// Whether the keyboard and the pointer were last used inside a part of the page. The Feed beside a Bot's conversation asks it before
// it moves the focus: a new question must never take the keyboard from somebody who writes to the Bot. The focus alone does not say
// it: a card that goes takes the focus with it.
import { useEffect, useRef, type RefObject } from 'react';

export function useHeld(el: RefObject<HTMLElement | null>, on: boolean): RefObject<boolean> {
  const held = useRef(false);
  useEffect(() => {
    if (!on) return undefined;
    const look = (e: Event): void => { held.current = e.target instanceof Node && el.current?.contains(e.target) === true; };
    document.addEventListener('focusin', look, true);
    document.addEventListener('pointerdown', look, true);
    return () => {
      document.removeEventListener('focusin', look, true);
      document.removeEventListener('pointerdown', look, true);
    };
  }, [el, on]);
  return held;
}
