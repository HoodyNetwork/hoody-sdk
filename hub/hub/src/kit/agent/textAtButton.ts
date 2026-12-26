// textAtButton: text typed while a question's card, or one of its buttons, has the keyboard. Enter and Space end a line or a
// word there, so on the card's buttons they press nothing until GATE_ARM.textMs after its last letter, and one that was refused
// starts the time again: held down, it presses nothing until it is let go. Text in the card's own field is no such text: Tab and
// Enter after it press the button at once. A click always counts. On the web only; the terminal card has the same rule in its
// own keys (GateCard.term.tsx).
import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { GATE_ARM } from './gateArm';

/** On one of the card's own buttons; a code block's Copy is not one. */
const atButton = (e: { target: EventTarget }): boolean => {
  const b = (e.target as Element).closest('button');
  return b !== null && !b.closest('figure');
};
/** On a button, or on the card itself. */
const noField = (e: { target: EventTarget; currentTarget: EventTarget }): boolean => e.target === e.currentTarget || atButton(e);
/** One character, or one taken back. A key with Ctrl, Alt or Cmd is a shortcut. */
const writes = (e: KeyboardEvent): boolean =>
  !e.ctrlKey && !e.altKey && !e.metaKey && ([...e.key].length === 1 || e.key === 'Backspace' || e.key === 'Delete');

export interface TextAtButton {
  /** For the card's own element. */
  handlers: { onKeyDownCapture: (e: KeyboardEvent) => void; onKeyUpCapture: (e: KeyboardEvent) => void; onPasteCapture: (e: ClipboardEvent) => void };
  /** An Enter or Space was refused and the time is not over: the card says so. */
  refused: boolean;
}

export function useTextAtButton(): TextAtButton {
  const until = useRef(Number.NEGATIVE_INFINITY);
  const heldSpace = useRef(false);
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    if (!refused) return undefined;
    let id: ReturnType<typeof setTimeout> | undefined;
    // Asked again when the time is up: a letter typed meanwhile moved the end.
    const look = (): void => {
      const left = until.current - GATE_ARM.now();
      if (left > 0) id = setTimeout(look, left);
      else setRefused(false);
    };
    look();
    return () => clearTimeout(id);
  }, [refused]);
  const text = (): void => { until.current = GATE_ARM.now() + GATE_ARM.textMs; };
  return {
    refused,
    handlers: {
      onKeyDownCapture: (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') { if (writes(e) && noField(e)) text(); return; }
        heldSpace.current = false;
        if (!atButton(e) || GATE_ARM.now() >= until.current) return;
        e.preventDefault();
        e.stopPropagation();
        heldSpace.current = e.key === ' ';
        text();
        setRefused(true);
      },
      // Some browsers press a button when Space is let go, whatever became of the key going down.
      onKeyUpCapture: (e) => {
        if (e.key !== ' ' || !heldSpace.current) return;
        heldSpace.current = false;
        e.preventDefault();
      },
      onPasteCapture: (e) => { if (noField(e)) text(); },
    },
  };
}
