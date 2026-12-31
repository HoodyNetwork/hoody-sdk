// Whether the mouse or the keyboard is on an entry of the menu: then its "..." shows. A finger does not count, it would leave them behind;
// and while the keyboard stands on something in the entry, a mouse that crosses it does not take that away.
import { useRef, useState, type FocusEvent, type PointerEvent } from 'react';

export function useNear() {
  const [near, setNear] = useState(false);
  const finger = useRef(false);
  return {
    near,
    on: {
      onPointerEnter: (e: PointerEvent) => { if (e.pointerType !== 'touch') setNear(true); },
      onPointerLeave: (e: PointerEvent) => { if (!e.currentTarget.querySelector(':focus-visible')) setNear(false); },
      // On the way down: the link in it keeps the press to itself.
      onPointerDownCapture: (e: PointerEvent) => { finger.current = e.pointerType === 'touch'; },
      onFocus: () => { if (!finger.current) setNear(true); finger.current = false; },
      onBlur: (e: FocusEvent) => { if (!e.currentTarget.contains(e.relatedTarget)) setNear(false); },
    },
  };
}
