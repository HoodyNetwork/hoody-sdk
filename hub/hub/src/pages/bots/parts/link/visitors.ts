// Whether the Bot's link is open to visitors now, as the reads prove it: one answer for the fact under the address while
// something is still in the way and for the card's head, which also looks at the keys' IP lists and at the address
// (LinkTab) before it says that anyone with a key can use the Bot.
import type { BotLink } from '../../data';
import { propagationBusy } from '../../logic';

export type Visitors = 'open' | 'off' | 'waiting' | 'checking' | 'noKeys';

export interface VisitorsRead {
  /** Keys that work now. */
  active: number;
  /** A change of the link, or of its keys, whose outcome is to be checked. */
  checking?: boolean | undefined;
  checkingKeys?: boolean | undefined;
  /** The link was made moments ago: it is still on its way. */
  fresh?: boolean | undefined;
}

/** The link's last change was not carried out everywhere, or nobody can say. */
export const linkUnsure = (link: BotLink, checking = false): boolean => checking || link.propagation?.state === 'failed' || link.propagation?.state === 'unknown';

/** Its last change is still on its way. */
export const linkApplying = (link: BotLink, fresh = false): boolean => fresh || propagationBusy(link.propagation);

export function visitorsOf(link: BotLink, { active, checking, checkingKeys, fresh }: VisitorsRead): Visitors {
  if (!link.visitors) return 'off';
  if (link.status !== 'active' || !link.ownerEnabled) return 'waiting';
  if (linkUnsure(link, checking) || linkApplying(link, fresh) || checkingKeys === true || !link.keysKnown) return 'checking';
  return active === 0 ? 'noKeys' : 'open';
}
