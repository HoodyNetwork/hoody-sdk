// What a discount code of the account says, for the web and the terminal alike.
import { byLocale, formatDate, formatNumber, useStrings } from '@kit';
import lineupStrings from '../lineup/strings.en.json';
import { planTitle } from '../logic';
import { useListings } from '../servers/data';
import type { Listing } from '../servers/logic';
import type { PlanCode, RawPlan } from '../types';
import strings from './strings.en.json';

export type W = ReturnType<typeof useStrings<typeof strings>>;
const and = byLocale((l) => new Intl.ListFormat(l, { type: 'conjunction' }));
const ORDER: Readonly<Record<PlanCode['state'], number>> = { usable: 0, unavailable: 1, used: 2, ended: 3 };

/** The code that works first, then the others. */
export const sorted = (codes: readonly PlanCode[] | undefined): PlanCode[] => [...(codes ?? [])].sort((a, b) => ORDER[a.state] - ORDER[b.state]);

/** Only an API that knows codes has any to show: a plan then carries `sale`, null when no code lowers it. */
export const codesKnown = (plans: readonly RawPlan[] | undefined): boolean => !!plans?.some((p) => p.sale !== undefined);

/** The usable code in a sentence: its percent and the plans it lowers, then its percent on the machines in stock (`bare`:
 *  what they are called). Only that it is ready, while nothing on sale names it or the plans differ in their percent. */
export function readyWords(w: W, plans: readonly RawPlan[] | undefined, code: string, machines: readonly Listing[] = [], bare = ''): string {
  const mine = (plans ?? []).filter((p) => p.sale?.code === code);
  const pct = mine[0]?.sale?.percentOff;
  const names = [...new Set(mine.map((p) => planTitle(p)).filter(Boolean))];
  if (mine.some((p) => p.sale?.percentOff !== pct)) return w('ready', { code });
  const metal = machines.flatMap((m) => m.terms).find((x) => x.code?.name === code)?.code?.percentOff;
  if (pct !== undefined && pct === metal && names.length) return w('off', { code, pct: formatNumber(pct), plans: and().format([...names, bare]) });
  const said = [
    ...(pct !== undefined && names.length ? [w('off', { code, pct: formatNumber(pct), plans: and().format(names) })] : []),
    ...(metal !== undefined ? [w('off', { code, pct: formatNumber(metal), plans: bare })] : []),
  ];
  return said.length ? said.join(' ') : w('ready', { code });
}

/** readyWords from what is on sale now; the machines are read where a code of the account works. */
export function useReadyWords(plans: readonly RawPlan[] | undefined): (code: string) => string {
  const w = useStrings(strings);
  const bare = useStrings(lineupStrings)('bare');
  const machines = useListings().data?.listings;
  return (code) => readyWords(w, plans, code, machines, bare);
}

export const became = (w: W, c: PlanCode): string => (c.state === 'used' && c.usedAt ? w('state.usedOn', { date: formatDate(c.usedAt) }) : w(`state.${c.state}`));
