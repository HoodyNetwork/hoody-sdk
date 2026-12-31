// Which computers of an UnreadComputers list are not read because their access rules keep this Hub out, for both of its drawings.
import type { UnreadComputer } from './UnreadComputers';
import { useShutComputers, useShutTitle } from './ShutOut';
import { isFault } from './UnreadComputers.pure';

export interface ShutUnread {
  readonly shut: readonly { computer: string; name: string }[];
  readonly others: readonly UnreadComputer[];
  /** The reason in one line, '' without one. */
  readonly reason: string;
  /** It is the only fault: the one row says it. */
  readonly only: boolean;
}

/** A computer that is off, still starting or signed out has a reason of its own. */
export function useShutUnread(computers: readonly UnreadComputer[]): ShutUnread {
  const ids = useShutComputers(computers.filter((c) => c.reason === 'noAnswer' || c.reason === 'unsure').map((c) => c.id));
  const shut = computers.filter((c) => ids.includes(c.id)).map((c) => ({ computer: c.id, name: c.name }));
  const others = shut.length ? computers.filter((c) => !ids.includes(c.id)) : computers;
  const reason = useShutTitle(shut);
  // One that did not start is told where the computers stand; it does not take the reason off the row. The panel lists it.
  return { shut, others, reason, only: reason !== '' && !others.some((c) => isFault(c.reason) && c.reason !== 'attention') };
}
