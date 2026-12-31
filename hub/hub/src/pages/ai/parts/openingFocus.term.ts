// Opening an agent's chat puts the keyboard in its message box, once, as opening a Bot does (bots/parts/openingFocus.term.ts): not
// before the agent's own state has been read (a waiting request comes with it, after the chat's words), not while a request of it
// waits (the card has the keyboard then), not when the person holds the keyboard elsewhere (kit useKeysHeld: the Agent pane, a
// dialog, another field) or already went on with Tab, F6 or a click.
// A new chat's first message opens the chat it made, so what is typed next goes on in its box.
import { useKeysHeld } from '@kit';
import { useEffect, useLayoutEffect, useRef } from 'react';
import type * as Web from './openingFocus';

/** The list hands the focus on to the opened chat before this. */
const AFTER_HANDOFF_MS = 80;
/** So long the agent's state is waited for: a chat that reads none (switched to quiet) still gets the keyboard. */
const STATE_WAIT_MS = 3000;

export const useChatOpeningFocus: typeof Web.useChatOpeningFocus = (box, chat, over, read, sure, gateWaits) => {
  const keys = useKeysHeld();
  const no = useRef(false);
  // With the card's own draw, never after the timer below.
  useLayoutEffect(() => { no.current = gateWaits; });
  useEffect(() => {
    if (chat === null || !read || over.current === chat) return undefined;
    const id = setTimeout(() => {
      over.current = chat;
      if (no.current || keys.held() || !box.current) return;
      box.current.focus({ preventScroll: true });
      // A kept message stands there: the Enter that opened the chat, held or pressed twice, must not send it.
      keys.arrived();
    }, sure ? AFTER_HANDOFF_MS : STATE_WAIT_MS);
    return () => clearTimeout(id);
  }, [box, chat, over, read, sure, keys]);
};
