// The Activity tab's chat box, for the move that puts the keyboard there (Jump to newest). The tab holds the slot; the box
// (Say) fills it with its own focus while it is drawn. The web's text area and the terminal's composer both take that
// focus, so the move is the same on both, with no search of the page for the box.
import { createContext, useContext, useEffect, useRef, type MutableRefObject } from 'react';

export interface ChatBoxHandle {
  focus(): void;
  /** Sends `text` to the Bot as the box's own Send does (its lock, its outcome), whatever stands in the box. False: it did not go,
   *  and it is not in the box either (other words stand there), so the caller still has it. */
  send(text: string): Promise<boolean>;
  /** Puts `text` into the box, for the person to send: under what they have written there, never over it. */
  fill(text: string): void;
}

const ChatBoxContext = createContext<MutableRefObject<ChatBoxHandle | null> | null>(null);

/** The tab's side: shares its slot with the box drawn inside it. */
export const ChatBoxProvider = ChatBoxContext.Provider;

/** The box's side: while it is drawn, the tab's slot moves the keyboard here, sends through it and fills it (read when asked).
 *  No tab, no slot. */
export function useChatBoxSlot(box: ChatBoxHandle): void {
  const slot = useContext(ChatBoxContext);
  const latest = useRef(box);
  latest.current = box;
  useEffect(() => {
    if (!slot) return undefined;
    const own: ChatBoxHandle = { focus: () => latest.current.focus(), send: (text) => latest.current.send(text), fill: (text) => latest.current.fill(text) };
    slot.current = own;
    return () => {
      if (slot.current === own) slot.current = null;
    };
  }, [slot]);
}
