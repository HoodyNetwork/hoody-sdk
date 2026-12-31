// What is to be done about money, from the plans and the wallet: servers that stop because auto-renew is off (their
// computers still run until then), and money that is owed or missing (logic.ts lowBalance).
import { commerceRules, serverDisplay, subscriptionPresentation } from '@core';
import { lowBalance, type LowBalance } from './logic';
import type { RawSub } from './types';

/** How many stop, when the first does, and what they cost together (null: a price is not known); null: none stops. */
export function stopsOff(subs: readonly RawSub[] | null | undefined): { count: number; date: string; cents: number | null } | null {
  const off = (subs ?? []).flatMap((s) => {
    const at = s?.auto_renew === false ? commerceRules.stopAhead(s)?.at : undefined;
    return at ? [{ at, cents: s.terms?.renewal?.chargeCents ?? null }] : [];
  }).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  if (!off.length) return null;
  return { count: off.length, date: off[0]!.at, cents: off.reduce<number | null>((sum, x) => (sum === null || x.cents === null ? null : sum + x.cents), 0) };
}

/** The saved name of the one server that stops; '' when several do, or when nobody gave it a name. */
export function stopName(subs: readonly RawSub[] | null | undefined): string {
  const off = (subs ?? []).filter((s) => s?.auto_renew === false && commerceRules.stopAhead(s)?.at);
  const shown = off.length === 1 ? serverDisplay(subscriptionPresentation(off[0])) : undefined;
  return shown?.named ? shown.label : '';
}

export type Matter = LowBalance | { kind: 'stops'; count: number; date: string; short: boolean };

/** At most two matters, the first one first: an unpaid server on hold, then servers that stop, then a renewal the wallet
 *  does not cover. `short`: turning auto-renew on is not enough, the wallet doesn't cover the servers that stop. */
export function mattersOf(subs: readonly RawSub[] | null | undefined, wallet: number | null, now: number): Matter[] {
  const low = lowBalance(subs, wallet, now);
  const off = stopsOff(subs);
  const stops: Matter[] = off ? [{ kind: 'stops', count: off.count, date: off.date, short: wallet !== null && off.cents !== null && off.cents > wallet }] : [];
  return low?.kind === 'held' ? [low, ...stops] : [...stops, ...(low ? [low] : [])];
}
