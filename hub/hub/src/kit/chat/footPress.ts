// On a touch screen a press on a message shows its foot (Copy, its menu, its time), and a press on the next one takes it away again: one
// message at a time. With a pointer or the keyboard the style sheet does it alone (Conversation.module.css). The mark is an attribute that
// no part draws, so a message drawn again keeps it.
import { useEffect, type RefObject } from 'react';

/** A message, or a row of the thread that only has its time to show. */
const HOST = '[data-copy-host], [data-foot-host]';
const SHOWN = 'data-foot-shown';
const CONTROL = 'a, button, input, textarea, select, summary, [role="button"], [contenteditable="true"]';

/** Listens on `thread` for as long as it is on screen. */
export function useFootPress(thread: RefObject<HTMLElement | null>, on = true): void {
  useEffect(() => {
    const el = thread.current;
    if (!el || !on) return undefined;
    const press = (e: MouseEvent) => {
      if ((e as PointerEvent).pointerType !== 'touch' || !(e.target instanceof Element) || e.target.closest(CONTROL)) return;
      // Words are being marked: that press is not for the foot.
      if (getSelection()?.isCollapsed === false) return;
      const host = e.target.closest(HOST), was = host?.hasAttribute(SHOWN);
      for (const x of el.querySelectorAll(`[${SHOWN}]`)) x.removeAttribute(SHOWN);
      if (host && !was) host.setAttribute(SHOWN, '');
    };
    el.addEventListener('click', press);
    return () => el.removeEventListener('click', press);
  }, [thread, on]);
}
