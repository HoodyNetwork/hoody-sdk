// What the Free part of Plans says, from the account's own free-server status (core useFreePlanStatus), and how the published
// countries stand in groups. No screen, no reads.
import type { FreePlanStatus } from '@core';

/** `have`: the account holds its free server. `ready`: one press claims it. `list`: on the list, nothing to do. `not`: the
 *  Free plan is closed to the account. `invite`: a code helps. `check`: the short check is open. The rest are said in words,
 *  with a way to ask again or to write to Support. */
export type FreeView = 'have' | 'ready' | 'list' | 'not' | 'invite' | 'check' | FreeWords;
export type FreeWords = 'replacing' | 'capacity' | 'mailbox' | 'review' | 'held' | 'heldEnded' | 'emailChange' | 'checkWaiting' | 'checkReview' | 'checkRefused';

/** Null: the status says nothing this page has words for. */
export function freeView(status: FreePlanStatus | undefined): FreeView | null {
  if (!status) return null;
  const { next, holding, policy } = status;
  if (next?.kind === 'replacing') return 'replacing';
  if (holding) return 'have';
  if (policy === 'unavailable') return 'not';
  // The older API: no reason against it and no server yet, so it can be claimed.
  if (!next) return policy === 'legacy' ? 'ready' : null;
  switch (next.kind) {
    case 'waiting':
    case 'checkPassed':
      return 'list';
    case 'held':
      return next.claim ? 'ready' : next.inviteAllowed ? 'invite' : next.ended ? 'heldEnded' : 'held';
    case 'invite':
      return 'invite';
    case 'review':
      return next.denied || next.inviteAllowed ? 'invite' : 'review';
    case 'checkRequired':
    case 'checkPhone':
      return next.canStart === false ? 'checkWaiting' : 'check';
    case 'unavailable':
      return 'not';
    case 'capacity':
    case 'mailbox':
    case 'emailChange':
    case 'checkWaiting':
    case 'checkReview':
    case 'checkRefused':
      return next.kind;
    default:
      return null;
  }
}

/** The Free plan's own size (hoody.com/pricing, docs account-plans). */
export const FREE = { computers: 3, cores: 2, ramGb: 3, diskGb: 20, mbits: 10, links: 5, ai: 1, snapshots: 2 } as const;

/** Asking again can change these; the others end with an email, or with Support. */
export const asksAgain = (view: FreeView): boolean => view === 'capacity' || view === 'held' || view === 'heldEnded' || view === 'emailChange' || view === 'review' || view === 'replacing';

export type GroupId = 'northAmerica' | 'eu' | 'europe' | 'asiaPacific' | 'more';
const EU = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'];
const GROUPS: readonly (readonly [GroupId, readonly string[]])[] = [
  ['northAmerica', ['US', 'CA']],
  ['eu', EU],
  ['europe', ['GB', 'CH', 'NO', 'IS']],
  ['asiaPacific', ['AU', 'NZ', 'JP', 'KR', 'SG']],
];

export interface CountryGroup { id: GroupId; codes: readonly string[] }

/** The published countries in their groups; one the groups don't know stands in the last. By name inside the large groups. */
export function countryGroups(codes: readonly string[], name: (code: string) => string, locale?: string): readonly CountryGroup[] {
  const left = new Set(codes);
  const byName = (list: readonly string[]) => [...list].sort((a, b) => name(a).localeCompare(name(b), locale));
  const out: CountryGroup[] = [];
  for (const [id, all] of GROUPS) {
    const here = all.filter((c) => left.delete(c));
    if (here.length) out.push({ id, codes: id === 'eu' ? byName(here) : here });
  }
  if (left.size) out.push({ id: 'more', codes: byName([...left]) });
  return out;
}

/** How many countries stand beside "the US, Canada, the EU"; null where one of those is not whole in the list, so the line
 *  has to count them all instead. */
export function moreThanBig(codes: readonly string[]): number | null {
  const all = new Set(codes);
  return ['US', 'CA', ...EU].every((c) => all.has(c)) && all.size > EU.length + 2 ? all.size - EU.length - 2 : null;
}
