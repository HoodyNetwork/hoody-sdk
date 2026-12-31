// talkParts.ts: what a host may put into the reading column (SessionView) when the conversation is not an agent's own chat: who answers,
// whose message a row is, a part drawn in a row's place, and the host's own guarded card for a request. The one chat library
// (kit/chat/Talk.tsx) gives them for a Bot; without them the column draws exactly what its source says.
import { createContext, type ReactNode } from 'react';
import type { ChatProvider } from '../chat/shape';
import type { IconName } from '../icons';
import type { GateEntry } from './source';

/** Who wrote a message that is not the reader's own, and the door it came through. */
export interface TalkBy {
  readonly name: string;
  readonly door?: { readonly icon?: IconName; readonly label: string };
  /** A person's message stands at the end edge like the reader's own; anyone else's at the start. */
  readonly side?: 'person' | 'other';
}

export interface TalkParts {
  /** Who answers, in place of the source's agent. `bot`: with the Bot's own mark; `face`: with that provider's, as in the chat's head. */
  readonly answerer?: { readonly name: string; readonly bot?: boolean; readonly face?: ChatProvider };
  readonly by?: (key: string) => TalkBy | undefined;
  /** Drawn in place of the block of this key; undefined: the column draws the block. */
  readonly node?: (key: string) => ReactNode | undefined;
  /** Draws a request with the host's own guards, in place of the card that answers through the source. */
  readonly gate?: (g: GateEntry) => ReactNode;
  /** The step lists are open by themselves, with their last five steps (an agent beside the thing it works on, a browser). */
  readonly stepsOpen?: boolean;
}

export const TalkPartsContext = createContext<TalkParts>(Object.freeze({}));
