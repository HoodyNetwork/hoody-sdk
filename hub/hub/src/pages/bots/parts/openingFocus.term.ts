// Opening a Bot puts the keyboard in its message box, once (the web's rule, openingFocus.ts), or, when a request of the Bot or of
// one of its tasks is known to wait by then, on that request's card (its answer field, never a button): not when the person holds the keyboard elsewhere (kit
// useKeysHeld: the Agent pane, a dialog, another field) or already went on with Tab, F6 or a click while the Bot loaded.
import { useKeysHeld } from '@kit';
import { useEffect, useLayoutEffect, useRef } from 'react';
import type * as Web from './openingFocus';

/** The list hands the focus on to the opened Bot (its title, or the Back line) before this. */
const AFTER_HANDOFF_MS = 80;

export const useOpeningFocus: typeof Web.useOpeningFocus = (box, botKey, over, gateWaits, askCard) => {
  const keys = useKeysHeld();
  const no = useRef(false);
  const ask = useRef(askCard);
  // With the card's own draw, never after the timer below.
  useLayoutEffect(() => { no.current = gateWaits; ask.current = askCard; });
  useEffect(() => {
    if (!over || over.current === botKey) return undefined;
    const id = setTimeout(() => {
      over.current = botKey;
      if (keys.held()) return;
      if (ask.current) { ask.current(); return; }
      if (no.current || !box.current) return;
      box.current.focus({ preventScroll: true });
      // A kept message stands there: the Enter that opened the Bot, held or pressed twice, must not send it.
      keys.arrived();
    }, AFTER_HANDOFF_MS);
    return () => clearTimeout(id);
  }, [box, botKey, over, keys]);
};
