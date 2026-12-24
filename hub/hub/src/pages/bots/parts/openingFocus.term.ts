// Opening a Bot puts the keyboard in its message box, once (the web's rule, openingFocus.ts): not while an approval of the Bot
// waits, not when the person holds the keyboard elsewhere (kit useKeysHeld: the Agent pane, a dialog, another field) or already
// went on with Tab, F6 or a click while the Bot loaded.
import { useKeysHeld } from '@kit';
import { useEffect, useLayoutEffect, useRef } from 'react';
import type * as Web from './openingFocus';

/** The list hands the focus on to the opened Bot (its title, or the Back line) before this. */
const AFTER_HANDOFF_MS = 80;

export const useOpeningFocus: typeof Web.useOpeningFocus = (box, botKey, over, gateWaits) => {
  const keys = useKeysHeld();
  const no = useRef(false);
  // With the card's own draw, never after the timer below.
  useLayoutEffect(() => { no.current = gateWaits; });
  useEffect(() => {
    if (!over || over.current === botKey) return undefined;
    const id = setTimeout(() => {
      over.current = botKey;
      if (no.current || keys.held() || !box.current) return;
      box.current.focus({ preventScroll: true });
      // A kept message stands there: the Enter that opened the Bot, held or pressed twice, must not send it.
      keys.arrived();
    }, AFTER_HANDOFF_MS);
    return () => clearTimeout(id);
  }, [box, botKey, over, keys]);
};
