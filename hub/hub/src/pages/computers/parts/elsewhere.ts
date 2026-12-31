// Whether a computer is outside the realm chosen at the top: its own page still opens by its link, but it can't become the current
// computer there (the shell would choose one of the realm again), so what needs that says so instead of failing.
import { chooseComputer, useCurrentComputer } from '@core';
import { useShellData, useStrings } from '@kit';
import strings from '../strings.en.json';
import type { Computer } from '../types';

type Placed = Pick<Computer, 'realm_ids'>;

/** The same question for each computer of a list. */
export function useIsElsewhere(): (c: Placed) => boolean {
  const { realmId } = useShellData();
  return (c) => realmId !== 'all' && Array.isArray(c.realm_ids) && !c.realm_ids.includes(realmId);
}

export const useElsewhere = (c: Placed): boolean => useIsElsewhere()(c);

export interface AsCurrent {
  /** Why nothing that works on the current computer can be opened for this one; absent where it can. */
  why?: string;
  /** The same for a button or a menu entry, spread into it. */
  off: { isDisabled: true; disabledReason: string } | Record<string, never>;
  /** Makes this computer the current one when it is not, then goes on; does nothing while `why` stands. */
  first: (then: () => void) => void;
}

/** For a way to a page that works on the current computer (Programs, Apps, a new chat, Schedules, the Board). */
export function useAsCurrent(c: Computer): AsCurrent {
  const t = useStrings(strings);
  const current = useCurrentComputer()?.container.id === c.id;
  const why = useElsewhere(c) && !current ? t(c.realm_ids?.length ? 'goto.elsewhere' : 'goto.nowhere', { name: c.name }) : undefined;
  return {
    ...(why ? { why } : {}),
    off: why ? { isDisabled: true, disabledReason: why } : {},
    first: (then) => {
      if (why) return;
      if (!current) chooseComputer(c);
      then();
    },
  };
}
