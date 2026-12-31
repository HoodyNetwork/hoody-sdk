// Opening a Bot puts the keyboard in its message box, once: not while an approval of the Bot waits (BotPane puts it on the card),
// not on a touch screen (it would open the on-screen keyboard), and not when the person holds the keyboard elsewhere or already
// went on to a control of the Bot while it loaded. The terminal's twin: openingFocus.term.ts.
import { useMedia, usePageFocus } from '@kit';
import { useEffect, useLayoutEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import { hiddenByPage, keyboardHeld } from './paneFocus';

/** The list hands the focus on to the opened Bot's title within this. */
const AFTER_HANDOFF_MS = 80;
/** An Enter this soon after the box got the keyboard was meant for the list (the terminal's arrival guard, the same time). */
const LATE_ENTER_MS = 300;
/** Longer than the pause before a held key repeats. */
const HELD_ENTER_MS = 1000;
/** Where opening a Bot by itself leaves the keyboard: nowhere, on the page around the box, on the Bot's title or on its row in the
 *  list. Anywhere else (a control, the details panel) the person, or the page for them, went on. */
const fromOpening = (at: Element | null, box: Element): boolean => at === null || at.contains(box) || at.matches('[data-hub-title]')
  || (at.closest('[role="row"], tr') !== null && !box.closest('[data-bot-pane]')?.contains(at));

/** Holds back the Enter that opened the Bot, pressed twice or still held: a kept message stands in the box, and it must not send
 *  it. Ends with any other key, with the first Enter after that, when the box loses the keyboard, or by itself once a held key
 *  would long have repeated. */
function holdLateEnter(el: HTMLElement): void {
  const at = performance.now();
  const end = (): void => { clearTimeout(over); el.removeEventListener('keydown', key, true); el.removeEventListener('blur', end); };
  let over = setTimeout(end, HELD_ENTER_MS);
  const key = (e: KeyboardEvent): void => {
    if (e.key === 'Enter' && !e.shiftKey && (e.repeat || performance.now() - at < LATE_ENTER_MS)) {
      e.preventDefault();
      e.stopPropagation();
      clearTimeout(over);
      over = setTimeout(end, HELD_ENTER_MS);
      return;
    }
    end();
  };
  el.addEventListener('keydown', key, true);
  el.addEventListener('blur', end);
}

/** `over` holds the key of the Bot whose opening is over (kept by the pane, which outlives the box). The terminal's twin also takes
 *  what puts the keyboard on the card that waits; here BotPane does that itself. */
export function useOpeningFocus(box: RefObject<HTMLTextAreaElement | null>, botKey: string, over: MutableRefObject<string> | undefined, gateWaits: boolean, _askCard?: () => void): void {
  const touch = useMedia('(pointer: coarse)');
  // In a tile the box takes the keyboard only from within the tile: a tile that starts beside others opens no Bot.
  const keyboard = usePageFocus();
  const no = useRef(false);
  // With the card's own draw, never after the timer below.
  useLayoutEffect(() => { no.current = touch || gateWaits; });
  useEffect(() => {
    if (!over || over.current === botKey) return undefined;
    const id = setTimeout(() => {
      over.current = botKey;
      const el = box.current;
      if (!el || no.current || hiddenByPage(el) || keyboardHeld(el)) return;
      const where = keyboard();
      if (where === 'elsewhere' || (where !== 'tile' && !fromOpening(document.activeElement, el))) return;
      el.focus({ preventScroll: true });
      if (document.activeElement === el) holdLateEnter(el);
    }, AFTER_HANDOFF_MS);
    return () => clearTimeout(id);
  }, [box, botKey, over, keyboard]);
}
