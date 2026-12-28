// A chosen file belongs to the conversation it was chosen in. Reading it takes a while: is the Bot restarted meanwhile, or its box closed
// (another Bot, another page), then the file goes into no other conversation, and it is named.
import { useState } from 'react';
import type { Pick } from './pick';

let opened = 0;

/** The conversation a Bot's message box writes to, as a key. It is another one when the Bot is restarted (its session goes, or is another
 *  one), and when the box is opened again. A new conversation gets its session with its first message only: that changes nothing. */
export function useConversation(botKey: string, uid: string, sessionId: string | null | undefined): string {
  const bot = `${botKey}:${uid}`;
  const session = sessionId ?? '';
  const [known, setKnown] = useState(() => ({ bot, session, n: ++opened }));
  let now = known;
  if (known.bot !== bot || known.session !== session) {
    // Set while drawing (React's way for a value that follows a prop): nothing is ever drawn for the old conversation again.
    now = { bot, session, n: known.bot !== bot || known.session !== '' ? ++opened : known.n };
    setKnown(now);
  }
  return `${now.bot}#${now.n}`;
}

export interface Reading {
  /** Its conversation is not the one shown any more (its files were named then), or it is over. */
  left: () => boolean;
  /** Ends it; true while it was still going on in its own conversation. */
  end: () => boolean;
}

export interface Readings {
  /** `picks` begin to be read. `onLeave`: called when their conversation is left, so that nobody waits for them. */
  begin: (picks: readonly Pick[], onLeave?: () => void) => Reading;
  /** Another conversation is shown, or none: every file still being read is named, once, in one line. */
  moved: () => void;
}

/** The files being read for one box. `onLeft` names the ones that were left behind; `onCount` hears how many readings go on. */
export function readingsOf(onLeft: (picks: readonly Pick[]) => void, onCount: (going: number) => void): Readings {
  const open = new Set<{ picks: readonly Pick[]; onLeave?: () => void }>();
  return {
    begin: (picks, onLeave) => {
      const one = { picks, onLeave };
      open.add(one);
      onCount(open.size);
      return {
        left: () => !open.has(one),
        end: () => {
          const was = open.delete(one);
          onCount(open.size);
          return was;
        },
      };
    },
    moved: () => {
      const all = [...open];
      open.clear();
      onCount(0);
      for (const x of all) x.onLeave?.();
      const picks = all.flatMap((x) => x.picks);
      if (picks.length > 0) onLeft(picks);
    },
  };
}
