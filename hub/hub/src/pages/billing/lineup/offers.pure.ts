// What can be had, without drawing: a shared plan and a whole machine in the same words, and what the machines have at least.
import type { commerceRules } from '@core';
import type { PlanCard } from '../logic';
import type { PlanRegion } from '../plans-regions';
import { delivery, fromTerm, splitTerm, termRates, units, type Delivery, type Listing, type TermCode } from '../servers/logic';

/**
 * Public plan terms that no answer of the API names before one buys. The website's plan table says the same; the first is
 * also the platform's default (`ai_multiplier_bare_metal`), the second stands on the website only.
 */
export const BARE_AI = 10;
export const FREE_SITES: Readonly<Record<string, number>> = { plus: 5, pro: 50, bare: 500 };

export interface Spot {
  country: string;
  city: string;
}

/** null: the data does not say. */
export interface Offer {
  key: string;
  kind: 'shared' | 'whole';
  name: string;
  cores: number | null;
  threads: number | null;
  ramGb: number | null;
  ramType: string;
  diskGb: number | null;
  netMbps: number | null;
  /** null on a whole machine: no fixed number. */
  computers: number | null;
  places: readonly Spot[];
  /** What a month costs as it is billed; null: not for sale. */
  monthCents: number | null;
  /** What is paid today and how many days it buys (null: a calendar month or a plan's own term). */
  firstCents: number | null;
  firstDays: number | null;
  setupCents: number | null;
  /** The plan's term shown, in months; null on a whole machine, whose term is `firstDays`. */
  months: number | null;
  /** The term asked for in the switch (months) that is not sold here: the price is another term's. */
  notFor: number | null;
  ready: Delivery;
  left: number | null;
  /** Can be bought now. */
  onSale: boolean;
  /** On sale, but no location has room. */
  full: boolean;
  plan?: PlanCard;
  listing?: Listing;
  /** A whole machine's price with this account's code; `wasCents`: the month without it, where today's price is the code's. */
  code?: TermCode;
  wasCents?: number;
}

const row = (c: PlanCard, id: string): number | null => {
  const r = c.rows.find((x) => x.id === id);
  if (r?.gb) return r.gb;
  const n = typeof r?.value === 'string' ? Number(/[\d.]+/.exec(r.value.replace(/,/g, ''))?.[0]) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
};
export const planFigure = row;

/** `places` null: not read (yet); empty: no location has room. `term`: the one its price is for; `asked`: the switch's. */
export function planOffer(c: PlanCard, places: readonly PlanRegion[] | null, term: commerceRules.BillingTerm | null, sold: boolean, asked: number | null = null): Offer {
  const full = places !== null && places.length === 0;
  return {
    key: `plan:${c.id}`, kind: 'shared', name: c.title,
    cores: row(c, 'cores'), threads: null, ramGb: row(c, 'ram'), ramType: '', diskGb: row(c, 'disk'), netMbps: row(c, 'net'),
    computers: c.computers,
    places: (places ?? []).map((p) => ({ country: p.country, city: p.name })),
    monthCents: term?.effectiveCentsPerMonth ?? c.priceCents, firstCents: term?.chargeCents ?? c.priceCents, firstDays: null, setupCents: null,
    months: term?.termMonths ?? 1, notFor: asked !== null && term && term.termMonths !== asked ? asked : null,
    ready: { k: 'now' }, left: null, onSale: sold && !full, full: sold && full, plan: c,
  };
}

/** A rental's days for a plan's term: machines are rented by the day (30, 90, 180, 365). */
const RENTED: Readonly<Record<number, number>> = { 1: 30, 3: 90, 6: 180, 12: 365 };
/** The switch's term in days; null: no switch, or a term no machine is ever rented for. */
export const daysOf = (months: number | null): number | null => (months === null ? null : (RENTED[months] ?? null));

/** `days`: the term asked for in the switch. A machine without it keeps its 30-day price. */
export function machineOffer(l: Listing, days: number | null = null): Offer {
  const own = days === null ? null : (l.terms.find((x) => x.days === days) ?? null);
  const month = own && own.days !== 30 ? null : (l.terms.find((x) => x.days === 30) ?? null);
  const first = own ?? month ?? fromTerm(l);
  const parts = first ? splitTerm(first) : { rental: null, setup: null };
  // No rate where a sale lowers the first payment (termRates): then what is paid today, by the month.
  const rate = first ? (termRates(l.terms).get(first.days)?.perMonthCents ?? (own ? Math.round(((parts.rental ?? first.totalCents) * 30) / own.days) : undefined)) : undefined;
  const code = first?.code;
  const missing = days !== null && days !== 30 && first && !own ? Number(Object.keys(RENTED).find((m) => RENTED[Number(m)] === days)) : null;
  return {
    key: `machine:${l.id}`, kind: 'whole', name: l.cpu,
    cores: l.cores, threads: l.threads, ramGb: l.ramGb, ramType: l.ramType, diskGb: l.diskGb, netMbps: l.bandwidthMbps,
    computers: null,
    places: l.country || l.city ? [{ country: l.country, city: l.city }] : [],
    monthCents: first ? (month ? (parts.rental ?? first.totalCents) : (rate ?? null)) : null,
    firstCents: first?.totalCents ?? null, firstDays: first?.days ?? null, setupCents: parts.setup || null,
    months: null, notFor: missing,
    ready: l.kind === 'stock' ? { k: 'now' } : delivery(l.deliveryHours),
    left: l.stockLeft, onSale: !!first, full: false, listing: l,
    ...(code ? { code, ...(code.today && (month || rate !== undefined) ? { wasCents: Math.round((code.listCents * 30) / first.days) } : {}) } : {}),
  };
}

/** How many drives are in it; null when a group does not say. */
export function drivesOf(o: Offer): number | null {
  const groups = o.listing?.disks ?? [];
  return groups.length && groups.every((d) => d.count) ? groups.reduce((n, d) => n + (d.count ?? 0), 0) : null;
}

/** Worth saying how many are left: few, or a row that stands for several equal machines. */
export const few = (o: Offer): boolean => o.onSale && o.left !== null && o.left > 0 && (o.left <= 3 || !!o.listing?.same);

/** How many machines these rows are: equal ones share a row. */
export const machineCount = (rows: readonly Offer[]): number => rows.reduce((n, o) => n + units(o.listing), 0);

/** The cheapest by the month, rented for the switch's term or not: a longer term never makes the "from" of the card rise. */
export const cheapest = (all: readonly Offer[]): Offer | undefined =>
  all.filter((o) => o.onSale && o.monthCents !== null).sort((a, b) => a.monthCents! - b.monthCents!)[0];

/** The smallest figure among the machines one can have now: the "from" of the Bare metal card. */
export function least(all: readonly Offer[], of: 'cores' | 'ramGb' | 'diskGb' | 'netMbps'): number | null {
  const n = all.filter((o) => o.onSale).map((o) => o[of]).filter((x): x is number => x !== null);
  return n.length ? Math.min(...n) : null;
}
