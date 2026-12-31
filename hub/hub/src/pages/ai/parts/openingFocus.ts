// Opening an agent's chat puts the keyboard in its message box: in a terminal, where nothing else takes a letter
// (openingFocus.term.ts). In a browser the opened chat keeps the focus where the page puts it.
import type { MutableRefObject, RefObject } from 'react';

/** `over` holds the chat whose opening is over (kept by the page, which outlives the box). `chat`: this chat, null where it is drawn
 *  beside another page. `read`: the chat has been read, so its words stand there. `sure`: the agent's own state has been read too,
 *  and only that says whether a request waits. */
export function useChatOpeningFocus(_box: RefObject<HTMLTextAreaElement | null>, _chat: string | null, _over: MutableRefObject<string>, _read: boolean, _sure: boolean, _gateWaits: boolean): void { /* the terminal's alone */ }
