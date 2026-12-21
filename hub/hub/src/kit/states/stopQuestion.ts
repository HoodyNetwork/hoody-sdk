// stopQuestion: the one rule for the warned "Stop tracking this?" question, shared by OutcomeBanner and HeldBand on
// both platforms (AGENTS.md "Attempts bind to their target"). The question belongs to the attempt it was opened for:
// it keeps the Stop tracking and the attempt of its opening, it is dropped (never just hidden) when the warning goes
// (`allowed` false) or another attempt takes the place (`attempt`, compared with Object.is), and its confirm runs only
// while both still hold. A dropped question never comes back on its own.
import { useState } from 'react';

export interface StopQuestion {
  /** The question is open, for the attempt shown now. */
  open: boolean;
  /** Opens it for the attempt shown now, keeping the Stop tracking given. */
  ask: (go: () => unknown) => void;
  /** Closes it; nothing runs. */
  close: () => void;
  /** The person's yes: closes it and runs the Stop tracking of its opening, only for the attempt it was opened for. */
  confirm: () => void;
}

/** `attempt`: the identity of the attempt shown (a hold or key, or the attempt's own record kept by the page: never an
 *  object rebuilt each render). `allowed`: Stop tracking may be asked right now. */
export function useStopQuestion(attempt: unknown, allowed: boolean): StopQuestion {
  const [asking, setAsking] = useState<{ go: () => unknown; attempt: unknown } | null>(null);
  const mine = asking !== null && allowed && Object.is(asking.attempt, attempt);
  if (asking && !mine) setAsking(null);
  return {
    open: mine,
    ask: (go) => { if (allowed) setAsking({ go, attempt }); },
    close: () => setAsking(null),
    confirm: () => {
      const go = mine ? asking.go : undefined;
      setAsking(null);
      // The host's own Stop tracking says its outcome; a rejection here has no one to tell, so it is not left unhandled.
      if (go) void Promise.resolve(go()).catch(() => undefined);
    },
  };
}
