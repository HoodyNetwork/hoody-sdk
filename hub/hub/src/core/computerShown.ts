// The one state a computer shows, wherever it is listed, picked or named: seven a person meets every day (running,
// starting, stopped, paused, failed, not known, expired) and two rare ones that end a computer (being deleted, its
// server reinstalled). It is core's one list of states (computerStanding), read from the whole row and not from the
// status word alone: a computer whose server ran out has the status `stopped`, and only `server_expired` says that
// nothing can start it again. Only 'attention' has another name here, because a list says what it is: not known. The
// words and the look are the kit's (kit/data/ComputerRow); what a page may do with the computer stays with its own rules.
import { computerStanding, type ComputerStanding } from './computer';

export type ComputerShownState = Exclude<ComputerStanding, 'attention'> | 'unknown';

/** The facts of a computer row this reads, as the API lists it. */
export interface ComputerShownFacts {
  readonly status?: unknown;
  readonly server_expired?: unknown;
}

/** A computer's shown state. A missing, malformed or new status word is 'unknown', never a guess. */
export function computerShownState(row: ComputerShownFacts | null | undefined): ComputerShownState {
  const s = computerStanding(row ?? {});
  return s === 'attention' ? 'unknown' : s;
}
