// The draft grows with its text (1-8 rows, the CSS caps it): shared by the Composer and the light box of a page's first view
// (kit/chat/AskField.tsx). It imports nothing of the chat, so a page can draw it at once.
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/** Sets the draft's height to its text's. The box around the composer keeps its height while the text is measured: with the draft at
 *  one row for that moment, the thread above would be taller and the browser would cut its scroll up, a line for each line of the
 *  draft. Never the composer's own box: on a phone the `plate` one is a grid whose rows stretch the draft to fill it. */
function fitToText(el: HTMLTextAreaElement, growing: boolean) {
  // Appending to a nonempty draft can use the current height as its floor.
  const reset = !growing && !!el.style.height && el.style.height !== 'auto';
  const around = reset ? el.parentElement?.parentElement : null;
  const previous = around?.style.minHeight ?? '';
  const hold = around ? `${around.offsetHeight}px` : '';
  if (around && previous !== hold) around.style.minHeight = hold;
  if (reset) el.style.height = 'auto';
  const height = `${el.scrollHeight}px`;
  if (el.style.height !== height) el.style.height = height;
  if (around && previous !== hold) around.style.minHeight = previous;
}

/** React keeps the `defaultValue` of a controlled box equal to its text. Each key would so change the box's child node, and the browser asks
 *  every :has() rule above the box again: in a Bot's chat of 500 messages one key made it work out 3,774 elements, without that write 1.
 *  Nothing here reads the default, so it answers what the box holds, and React finds nothing to write. */
function defaultIsText(el: HTMLTextAreaElement) {
  if (Object.hasOwn(el, 'defaultValue')) return;
  Object.defineProperty(el, 'defaultValue', { configurable: true, get: () => el.value, set: () => undefined });
}

/** Measured again when the box changes width: a box first laid out narrow (a frame still settling, a phone layout switching in) would
 *  otherwise keep the height its text had at that width. `own`: the height a person gave the box (boxHeight.ts); it stays at that, whatever is
 *  written, and 0 gives it back to its text. */
export function useGrowBox(inputRef: RefObject<HTMLTextAreaElement | null>, draft: string, own = 0): void {
  const measured = useRef<{ box: HTMLTextAreaElement; text: string; width: number } | null>(null);
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    defaultIsText(el);
    if (own > 0) {
      measured.current = null;
      if (el.style.height !== `${own}px`) el.style.height = `${own}px`;
      return;
    }
    const width = el.offsetWidth;
    const last = measured.current;
    const sameBox = last?.box === el && last.width === width;
    if (sameBox && last.text === draft) return;
    fitToText(el, sameBox && !!last.text && draft.startsWith(last.text));
    measured.current = { box: el, text: draft, width };
  }, [draft, inputRef, own]);
  useEffect(() => {
    const el = inputRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      const last = measured.current;
      if (!entry || last?.box !== el) return;
      const width = Math.round(entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width);
      if (last.width === width) return;
      last.width = width;
      fitToText(el, false);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [inputRef]);
}
