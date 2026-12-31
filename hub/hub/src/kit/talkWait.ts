// The early head of a talk, for pages: on a phone the shell shows a Bot's or a chat's face and name at once and the talk follows. The
// shell owns that layer (shell/arriving/TalkWait.tsx, fed by the lists it has read) and gives it here, the way it gives
// RenameRealmsContext in realmRename.ts.
import { type ComponentType, createContext, useContext } from 'react';

/** Which talk: a Bot, or an agent's chat as its address names it. */
export type TalkAt =
  | { kind: 'bot'; key: string }
  | { kind: 'chat'; sid: string; computer: string; realm: string; idend: string };

export interface EarlyHead {
  /** The layer, for a page that still reads its talk. */
  readonly Layer: ComponentType<{ at: TalkAt }>;
  /** The name that stood there for exactly this talk on the way in; null for any other. */
  readonly nameShown: (at: TalkAt) => string | null;
}

export const EarlyHeadContext = createContext<EarlyHead | null>(null);

/** The early head where a talk opens over the whole screen (a phone's browser); null everywhere else, the terminal and a page without
 *  the shell included. */
export function useEarlyHead(): EarlyHead | null {
  return useContext(EarlyHeadContext);
}
