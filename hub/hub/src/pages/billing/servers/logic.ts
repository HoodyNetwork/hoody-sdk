// Pure rules of the Bare metal view: the listing view-model, term quotes, the range bounds and search words
// the view's filters use, delivery and money words, and the reservation view-model. Filtering and sorting
// are not here: View.tsx runs them through useDataView. No DOM, no network.

import type { commerceRules, listingRules } from '@core';
import { hubDir } from '@kit/pure';

// ── Listings ────────────────────────────────────────────────────────────────────────────

export interface Term {
  /** The term in days, as the kit spells it. */
  days: number;
  priceCents: number | null;
  /** One-time setup fee; null when the total already includes it. */
  feeCents: number | null;
  /** What the first payment is. Authoritative. */
  totalCents: number;
  /** Days the server is held after the term, when the kit says so. */
  holdDays: number | null;
  /** True while a sale cuts this term's first payment (the row names a higher list price): its renewals cost the
   *  list price, so `priceCents` is not what a month costs after the first term. */
  sale?: boolean;
  /** What this account's discount code does to the term. It is used up by the rental, and every renewal keeps its price. */
  code?: TermCode;
}

export interface TermCode {
  percentOff: number;
  /** The normal rental of the term, without the code. */
  listCents: number;
  /** What the term costs again when it is renewed. */
  renewCents: number;
  /** The price paid today is the code's. False: the listing's own offer is cheaper today, the code lowers the renewals. */
  today: boolean;
  /** The code itself; null when this session may not see it. */
  name: string | null;
}

export interface Listing {
  /** Opaque listing id: used in URLs and links, never shown. */
  id: string;
  kind: 'stock' | 'offer';
  name: string;
  /** ISO 3166 alpha-2, upper case, or ''. */
  country: string;
  city: string;
  datacenter: string;
  cpu: string;
  /** The row's other model name, when it gives two that differ (a stock row's top-level `model` beside its hardware
   *  `specs.cpu.model`): never shown, but search finds the listing by it. */
  cpuAlt?: string;
  featured: boolean;
  stockLeft: number | null;
  /** Hours until the server is delivered after payment; 0 is now. */
  deliveryHours: number | null;
  setupMinutes: number | null;
  cores: number | null;
  threads: number | null;
  ramGb: number | null;
  ramType: string;
  diskGb: number | null;
  diskSummary: string;
  /** The disk kinds the row names (HDD, SSD, NVMe, SAS), for the disk type filter; empty when it names none. */
  diskTypes: readonly DiskType[];
  /** Each group of identical disks the row lists (core's MarketRow disks), in its order; empty when it lists none. */
  disks: readonly commerceRules.MarketDisk[];
  /** RAM speed in MHz (stock rows only). */
  ramMhz: number | null;
  region: string;
  /** IPv6 on the machine: a stock row says yes or no; an offer row does not say (null). */
  ipv6: boolean | null;
  /** A virtual machine rather than a whole one, when the row says (stock rows only). */
  isVm: boolean | null;
  /** What the machine is built for (compute, memory, storage, general, gpu); null when the row does not say. */
  category: string | null;
  bandwidthMbps: number | null;
  trafficTb: number | null;
  trafficUnlimited: boolean;
  ipv4: number | null;
  cpuScore: number | null;
  /** What the score measures ('geekbench_multi', 'geekbench_single', 'passmark'), when the row says. */
  cpuScoreType: string | null;
  terms: Term[];
  /** Where a list shows equal machines as one row (oneOfEach): the ids of all of them, this one's included. */
  same?: readonly string[];
}

/** How many machines a row stands for. */
export const units = (l: Pick<Listing, 'same'> | undefined): number => l?.same?.length ?? 1;

/** How many machines these rows are. */
export const machinesIn = (rows: readonly Pick<Listing, 'same'>[]): number => rows.reduce((n, l) => n + units(l), 0);

// The equals each machine was last listed with. When the one an opened row offers is rented, the row stays open with the others.
const equals = new Map<string, readonly string[]>();

/** The row that stands for this machine: its own, the one of its equals, or, once it is gone, the one of those left. */
export const rowOf = (rows: readonly Listing[], id: string | undefined): Listing | undefined => {
  if (id === undefined) return undefined;
  const has = (l: Listing, x: string) => l.id === x || !!l.same?.includes(x);
  return rows.find((l) => l.id === id) ?? rows.find((l) => has(l, id)) ?? rows.find((l) => equals.get(id)?.some((x) => has(l, x)));
};

// Which one of equal machines a row offers differs from visit to visit, so that two people do not both go for the same one while
// others stand beside it. Within a visit it stays the same while the same machines are there.
const VISIT = Math.floor(Math.random() * 0x7fffffff);
const drawn = (id: string): number => [...id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 0x01000193), VISIT) >>> 0;

/**
 * Equal machines as one row that says how many there are: equal in everything a row, the opened machine and the order say.
 * The id, the provider's own name and the data center are left out of the comparison; the row keeps those of the machine it offers.
 * Each row stands where the first of its machines stood.
 */
export function oneOfEach(list: readonly Listing[]): Listing[] {
  const groups = new Map<string, Listing[]>();
  for (const l of list) {
    const key = JSON.stringify({ ...l, id: '', name: '', datacenter: '', stockLeft: l.stockLeft === 0 ? 0 : null });
    const group = groups.get(key);
    if (group) group.push(l);
    else groups.set(key, [l]);
  }
  return [...groups.values()].map((group) => {
    if (group.length === 1) {
      equals.delete(group[0]!.id);
      return group[0]!;
    }
    const same = group.map((l) => l.id);
    for (const id of same) equals.set(id, same);
    const pick = group.reduce((a, b) => (drawn(b.id) < drawn(a.id) ? b : a));
    // A row in stock is one machine unless it says more; a pre-order that names no number stays without one.
    const each = group.map((l) => l.stockLeft ?? (l.kind === 'stock' ? 1 : null));
    return { ...pick, same, stockLeft: each.includes(null) ? null : each.reduce<number>((n, x) => n + (x ?? 0), 0) };
  });
}

/**
 * The order summary's parts of one term. A stock row carries no setup fee of its own and may carry no rental:
 * each is derived from the total when the other is known, and neither is shown when neither is.
 */
export function splitTerm(term: Pick<Term, 'priceCents' | 'feeCents' | 'totalCents'>): { rental: number | null; setup: number | null } {
  const { priceCents: price, feeCents: fee, totalCents: total } = term;
  const setup = fee ?? (price !== null && total > price ? total - price : null);
  const rental = price ?? (fee !== null ? total - fee : null);
  return { rental, setup };
}

/** The first payment without the code, to be struck beside today's; null when today's price is not the code's. */
export const withoutCode = (term: Term): number | null =>
  (term.code?.today && term.priceCents !== null ? term.totalCents - term.priceCents + term.code.listCents : null);

/** Renewed at the list price: a sale cuts today's payment and no code of the account lowers the next ones. */
export const saleEnds = (terms: readonly Pick<Term, 'sale' | 'code'>[]): boolean => terms.some((x) => x.sale && !x.code);

// ── Price per month and the saving of a longer term ────────────────────────────────────

/** The month a per-month price stands for: 30 days. A term's per-month price is its rental / its days x 30, for every
 *  term alike (a 365-day term is not "12 months"), so the prices of one listing compare as one rate. */
export const MONTH_DAYS = 30;

/** One term's rate: what it costs per month, and how much less than the listing's shortest term paid again and again
 *  (whole percent, rounded down; null when it saves less than 1%, or for the shortest term itself). */
export interface TermRate {
  days: number;
  perMonthCents: number;
  savePercent: number | null;
}

/** A year saves against twelve payments of 30 days, as hoody.com counts it: 365 days compare as 360. Only the percent is
 *  counted so; no price is. */
const comparedDays = (d: number): number => (d % 365 === 0 ? (d / 365) * 12 * MONTH_DAYS : d);

const goodDays = (d: number): boolean => Number.isSafeInteger(d) && d > 0;
const goodCents = (c: number | null): c is number => c !== null && Number.isSafeInteger(c) && c > 0;

/**
 * Every term's price per month and its saving. The API sends no term discount for a bare-metal term (only each term's
 * price), so the saving is worked out against the shortest term's daily rate: floor(100 x (1 - rate / shortest rate)),
 * a year counted as twelve times 30 days (comparedDays).
 *
 * While a sale cuts any term of the listing (Term.sale), no term has a rate: the cut is on the first payment only and
 * renewals cost the list price, so a price per month or a saving worked out from it would not be what a month costs.
 * The label keeps the first payment, which is what is charged.
 *
 * The rate is the rental: the one-time setup fee is not part of a month (renewals cost the rental only). When any
 * term's rental cannot be told apart from its fee, every term uses its first payment instead, so the rates of one
 * listing never mix the two. Integer arithmetic only: no float rounding moves a percent or a cent. A term with no
 * positive whole day count or amount has no rate (it is left out of the map).
 */
export function termRates(terms: readonly Pick<Term, 'days' | 'priceCents' | 'feeCents' | 'totalCents' | 'sale'>[]): Map<number, TermRate> {
  if (terms.some((t) => t.sale === true)) return new Map();
  const valid = terms.filter((t) => goodDays(t.days));
  const rentals = valid.map((t) => splitTerm(t).rental);
  // A rental of 0 is known (a term paid by its setup fee alone): it keeps the rental basis and shows $0 / month.
  const useRental = rentals.every((c) => c !== null && Number.isSafeInteger(c) && c >= 0);
  const rows = valid
    .map((t, i) => ({ days: t.days, cents: useRental ? (rentals[i] as number) : t.totalCents }))
    .filter((r) => (useRental ? r.cents >= 0 : goodCents(r.cents)))
    .sort((a, b) => a.days - b.days);
  const out = new Map<number, TermRate>();
  const base = rows[0];
  for (const r of rows) {
    // Rounded half up to the cent: cents x 30 / days.
    const perMonthCents = Math.floor((2 * r.cents * MONTH_DAYS + r.days) / (2 * r.days));
    let savePercent: number | null = null;
    // A free shortest term has no daily rate to compare with: no saving is shown against it.
    if (base && base.cents > 0 && r.days > base.days) {
      // 1 - (r.cents / days) / (base.cents / base days), as one fraction of integers, floored.
      const [days, baseDays] = [comparedDays(r.days), comparedDays(base.days)];
      const num = 100 * (base.cents * days - r.cents * baseDays);
      const den = base.cents * days;
      const pct = num > 0 ? (num - (num % den)) / den : 0;
      savePercent = pct >= 1 ? pct : null;
    }
    if (!out.has(r.days)) out.set(r.days, { days: r.days, perMonthCents, savePercent });
  }
  return out;
}

/** The cheapest first payment over the terms, or null when the listing cannot be priced. */
export function fromTerm(l: Pick<Listing, 'terms'>): Term | null {
  let best: Term | null = null;
  for (const t of l.terms) if (best === null || t.totalCents < best.totalCents) best = t;
  return best;
}

export const buyable = (l: Pick<Listing, 'terms'>): boolean => l.terms.length > 0;

/** The listing with the cheapest 30-day rental, and that term; null when none can be rented for 30 days at a price. At
 *  the same price the smaller first payment wins, then the machine in stock before a pre-order. */
export function cheapestMonth<L extends Pick<Listing, 'terms'> & Partial<Pick<Listing, 'kind'>>>(listings: readonly L[]): { listing: L; term: Term & { priceCents: number } } | null {
  let best: { listing: L; term: Term & { priceCents: number } } | null = null;
  for (const listing of listings) {
    for (const t of listing.terms) {
      if (t.days !== 30 || t.priceCents === null || t.priceCents <= 0) continue;
      const by = best === null ? -1 : t.priceCents - best.term.priceCents || t.totalCents - best.term.totalCents || Number(listing.kind === 'offer') - Number(best.listing.kind === 'offer');
      if (by < 0) best = { listing, term: { ...t, priceCents: t.priceCents } };
    }
  }
  return best;
}

/** The cheapest 30-day rental among the listings that can be bought (the setup fee is not the month's price). */
export function bareFromCents(listings: readonly (Pick<Listing, 'terms'> & Partial<Pick<Listing, 'kind'>>)[]): number | null {
  return cheapestMonth(listings)?.term.priceCents ?? null;
}

/** The price a listing is ordered by: the "From" price its card shows, its cheapest first payment (as the price filter
 *  reads it); null when it cannot be priced. */
export function orderCents(l: Pick<Listing, 'terms'>): number | null {
  return fromTerm(l)?.totalCents ?? null;
}

/**
 * The list's default order: buyable before not for sale, in stock before pre-orders; within each, featured first,
 * then the cheapest "From" price first (a listing that cannot be priced last). Ties keep the order the server listed
 * them in; the sort is stable.
 */
export function featuredOrder<L extends Pick<Listing, 'kind' | 'terms' | 'featured'>>(list: readonly L[]): L[] {
  const rank = (l: L) => (buyable(l) ? 0 : 2) + (l.kind === 'stock' ? 0 : 1);
  const cents = new Map(list.map((l) => [l, orderCents(l) ?? Number.MAX_SAFE_INTEGER]));
  return [...list].sort((a, b) => rank(a) - rank(b) || Number(b.featured) - Number(a.featured) || cents.get(a)! - cents.get(b)!);
}

/** The term for a day count, else the shortest one (the default pick). */
export function termFor(l: Pick<Listing, 'terms'>, days: string | undefined): Term | null {
  const n = days === undefined ? NaN : Number(days);
  const sorted = [...l.terms].sort((a, b) => a.days - b.days);
  return sorted.find((t) => t.days === n) ?? sorted[0] ?? null;
}

/** A listing as core's listing facts read it (listingRules.listingFacts): the same facts Billing's checkout shows. */
export function factsOf(l: Listing): listingRules.FactsInput {
  return {
    kind: l.kind, model: l.cpu || null, cores: l.cores, threads: l.threads, cpuScore: l.cpuScore, cpuScoreType: l.cpuScoreType,
    ramGb: l.ramGb, ramType: l.ramType || null, ramMhz: l.ramMhz, disks: [...l.disks], diskGb: l.diskGb, diskSummary: l.diskSummary || null,
    bandwidthMbps: l.bandwidthMbps, trafficTb: l.trafficTb, trafficUnlimited: l.trafficUnlimited, ipv4Count: l.ipv4, isVm: l.isVm,
    category: l.category, datacenter: l.datacenter || null, city: l.city || null, region: l.region || null, country: l.country || null,
    deliveryHours: l.deliveryHours, setupMinutes: l.setupMinutes, stockLeft: l.stockLeft,
  };
}

// ── Filters ─────────────────────────────────────────────────────────────────────────────
// Search, filters and sort come from useDataView in view.tsx; these are the values it offers.

export const CORES_RANGE = { min: 2, max: 64 } as const;
export const RAM_RANGE = { min: 8, max: 512 } as const;
export const DISK_RANGE = { min: 100, max: 8000 } as const;
export const PRICE_RANGE = { min: 0, max: 300 } as const;
export const BANDWIDTH_RANGE = { min: 100, max: 10000, step: 100 } as const;
export const TRAFFIC_RANGE = { min: 1, max: 100 } as const;

/** The disk kinds the API filters by (`disk_types` of GET /servers/available). */
export const DISK_TYPES = ['HDD', 'SSD', 'NVMe', 'SAS'] as const;
export type DiskType = (typeof DISK_TYPES)[number];

/**
 * The disk kinds of a raw row: each disk's own `type` (stock `specs.disks.config`, offer `disks`), matched to
 * DISK_TYPES whatever its case; with none named there, the words of the summary ("2 x 1 TB NVMe").
 */
export function diskTypesOf(disks: readonly unknown[], summary: string): DiskType[] {
  const found = new Set<DiskType>();
  const add = (word: string) => {
    const hit = DISK_TYPES.find((d) => d.toLowerCase() === word.toLowerCase());
    if (hit) found.add(hit);
  };
  for (const d of disks) if (d && typeof d === 'object' && typeof (d as { type?: unknown }).type === 'string') add((d as { type: string }).type);
  if (!found.size) for (const w of summary.split(/[^A-Za-z]+/)) add(w);
  return DISK_TYPES.filter((d) => found.has(d));
}

/** Every machine names all its drives, and none is a hard drive (HDD, SAS): then a page may say "only SSD and NVMe". */
export const ssdOnly = (machines: readonly (Pick<Listing, 'diskTypes' | 'disks'> | undefined)[]): boolean =>
  machines.length > 0 && machines.every((l) => !!l?.diskTypes.length && l.diskTypes.every((d) => d === 'SSD' || d === 'NVMe') && l.disks.every((d) => !!d.type));

/** A RAM type as the filter keys it: one spelling whatever the row's case or spacing ("ddr4  ecc" = "DDR4 ECC"). */
export const ramTypeKey = (s: string): string => s.trim().replace(/\s+/g, ' ').toUpperCase();

/** A disk type typed in any case, as DISK_TYPES spells it; anything else unchanged. */
export const diskTypeKey = (s: string): string => DISK_TYPES.find((d) => d.toLowerCase() === s.trim().toLowerCase()) ?? s;

/** A multi filter's URL value ("a,b") with each item in its key's spelling; undefined stays undefined. */
export const canonList = (v: string | undefined, key: (s: string) => string): string | undefined => (v === undefined ? v : v.split(',').map(key).join(','));

/** Traffic as one number for the range filter: unlimited reads as more than any allowance. */
export const trafficValue = (l: Pick<Listing, 'trafficTb' | 'trafficUnlimited'>): number | null => (l.trafficUnlimited ? Number.MAX_SAFE_INTEGER : l.trafficTb);

/** The cheapest first payment in dollars to the cent (the price filter's value), or null for a listing that cannot be
 *  priced. Never rounded: a $9.99 listing is under a $10 floor and a $10.49 one is over a $10 ceiling. */
export const fromDollars = (l: Pick<Listing, 'terms'>): number | null => {
  const t = fromTerm(l);
  return t === null ? null : t.totalCents / 100;
};

/** The countries present, by code, with their names, for the country chip. */
export function countries(list: readonly Listing[], name: (code: string) => string): { code: string; name: string }[] {
  const codes = [...new Set(list.map((l) => l.country).filter(Boolean))];
  return codes.map((code) => ({ code, name: name(code) })).sort((a, b) => a.name.localeCompare(b.name));
}

// The list leaves the listing's server name out, but a search for it still finds the row.
export const searchWords = (l: Listing, countryName: string): string[] => [l.name, l.country, countryName, l.city, l.datacenter, l.cpu, l.cpuAlt ?? ''];

/** The list's Cores / threads cell: "4 / 8"; the cores alone when the threads are not given or are the same number;
 *  "— / 8" when only the threads are given; '' when neither is. */
export const coresPair = (l: Pick<Listing, 'cores' | 'threads'>): string =>
  l.cores === null ? (l.threads === null ? '' : `— / ${l.threads}`) : l.threads === null || l.threads === l.cores ? String(l.cores) : `${l.cores} / ${l.threads}`;

// ── Money and time ──────────────────────────────────────────────────────────────────────

// An amount reads left to right inside a right-to-left sentence (as billing's isolate).
const isolated = (text: string): string => (hubDir() === 'rtl' ? `⁦${text}⁩` : text);

/** "$39" or "$39.50": whole dollars drop the cents. */
export function money(cents: number | null): string {
  if (cents === null || !Number.isFinite(cents)) return '';
  const whole = cents % 100 === 0;
  return isolated(new Intl.NumberFormat('en', { style: 'currency', currency: 'USD', minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(cents / 100));
}

/** One amount of a summary that adds up (rental + setup = total): when any line has cents, every line shows them
 *  ("$27.00", "$0.99", "$27.99"), so the column reads as a sum. Otherwise as money(). */
export function moneyIn(cents: number | null, lines: readonly (number | null)[]): string {
  if (cents === null || !Number.isFinite(cents)) return '';
  if (!lines.some((c) => c !== null && Number.isFinite(c) && c % 100 !== 0)) return money(cents);
  return isolated(new Intl.NumberFormat('en', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100));
}

/** A reservation's quoted ledger (rental, setup fee, the total paid) as a summary that adds up: one line with cents
 *  gives every line cents (moneyIn over the same set), as the order footer's. '' for an amount the API did not send. */
export function reservationMoney(q: { rentalCents: number | null; setupFeeCents: number | null }, paidCents: number | null): { rental: string; setup: string; paid: string } {
  const lines = [q.rentalCents, q.setupFeeCents, paidCents];
  return { rental: moneyIn(q.rentalCents, lines), setup: moneyIn(q.setupFeeCents, lines), paid: moneyIn(paidCents, lines) };
}

export type Delivery = { k: 'now' } | { k: 'hours'; n: number } | { k: 'days'; n: number } | { k: 'unknown' };

export function delivery(hours: number | null): Delivery {
  if (hours === null || !Number.isFinite(hours) || hours < 0) return { k: 'unknown' };
  if (hours === 0) return { k: 'now' };
  if (hours < 48) return { k: 'hours', n: Math.round(hours) };
  return { k: 'days', n: Math.round(hours / 24) };
}

/** When a listing arrives. At once is only one in stock that is for sale: a pre-order that lists no wait says one hour, and
 *  one that is not for sale promises nothing. */
export function deliveryOf(l: Pick<Listing, 'kind' | 'terms' | 'deliveryHours'>): Delivery {
  const d = delivery(l.deliveryHours);
  if (d.k !== 'now') return d;
  return l.kind !== 'stock' ? { k: 'hours', n: 1 } : buyable(l) ? d : { k: 'unknown' };
}

/** What a wallet balance means against a total: enough, or short by this much. */
export function shortfall(balanceCents: number | null, totalCents: number | null): { ok: true } | { ok: false; shortBy: number } | null {
  if (balanceCents === null || totalCents === null) return null;
  return balanceCents >= totalCents ? { ok: true } : { ok: false, shortBy: totalCents - balanceCents };
}

// ── Reservations ────────────────────────────────────────────────────────────────────────

export interface Reservation {
  id: string;
  name: string;
  /** Optional location from the offer at order time. A name alone is never evidence of a country. */
  country?: string;
  city?: string;
  state: 'pending' | 'fulfilled' | 'refunded';
  days: number | null;
  paidCents: number | null;
  cores: number | null;
  ramGb: number | null;
  diskGb: number | null;
  /** Absent where the order's snapshot does not say it. */
  bandwidthMbps?: number;
  /** Promised delivery, epoch ms. */
  readyBy: number | null;
  createdAt: number;
  /** The terms quoted when it was paid for (the reservation's own, not the offer's today). */
  quoted: {
    deliveryHours: number | null;
    setupMinutes: number | null;
    /** Days the data is kept after the term ends, then deleted; 0 is none. */
    holdDays: number | null;
    /** Money: null when this caller may not read financials. */
    rentalCents: number | null;
    setupFeeCents: number | null;
  };
  /** What it was delivered as, once fulfilled (full ids: shown masked, never written into text). */
  serverId: string | null;
  rentalId: string | null;
}

export interface ReservationPage {
  rows: Reservation[];
  total: number;
}


/** A pending reservation past its promised date. */
export const overdue = (r: Reservation, now: number): boolean => r.state === 'pending' && r.readyBy !== null && r.readyBy < now;

export const pendingCount = (rows: readonly Reservation[]): number => rows.filter((r) => r.state === 'pending').length;

export const TABS = ['listings', 'reservations'] as const;
export type Tab = (typeof TABS)[number];
export const isTab = (v: string | undefined): v is Tab => !!v && (TABS as readonly string[]).includes(v);
