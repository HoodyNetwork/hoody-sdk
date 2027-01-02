// A raw row of the bare-metal market as the page's listing. Pure, so the first-run offers (pages/onboarding) read the
// market through the same rule as the Bare metal view (billing/links.ts hands it on).
import { commerceRules, listingRules } from '@core';
import { diskTypesOf, type Listing, type Term, type TermCode } from './logic';

type Rec = Record<string, unknown>;
const rec = (x: unknown): Rec => (x && typeof x === 'object' ? (x as Rec) : {});

/** A raw row's disks with their kinds: stock rows under specs.disks.config, offer rows under disks. */
const rawDisks = (raw: unknown): unknown[] => {
  const o = rec(raw);
  const stock = rec(rec(o.specs).disks).config;
  return Array.isArray(stock) ? stock : Array.isArray(o.disks) ? o.disks : [];
};

/** A raw row of either rail as the page's listing (what the stock and offers reads select). */
export function listingOf(kind: 'stock' | 'offer', raw: unknown, i: number): Listing {
  return toListing(kind === 'stock' ? commerceRules.normalizeStockRow(raw, i) : commerceRules.normalizeOfferRow(raw, i), raw);
}

/** One rail's answer as listings; an answer without a list throws, so the read is failed, never "nothing on sale". */
export function listingsOf(kind: 'stock' | 'offer', raw: unknown): Listing[] {
  const d = rec(raw).data;
  if (!Array.isArray(d)) throw new Error('bad list');
  return d.map((r, i) => listingOf(kind, r, i));
}

/** A stock row's top-level model when it differs from the model shown (core shows the hardware's specs.cpu.model
 *  first): search finds the listing by either name. */
function otherModel(raw: unknown, shown: string): string | undefined {
  const alt = commerceRules.modelOrNull(rec(raw).model);
  return alt && alt.toLowerCase() !== shown.toLowerCase() ? alt : undefined;
}

/** Whether a sale cuts this term's first payment: the row then names the term's list price beside its price (a stock
 *  row in the tier's `list_price`, an offer row in `list_pricing_rules`). Renewals cost that list price. */
function onSale(kind: 'stock' | 'offer', raw: unknown, day: string): boolean {
  const row = rec(raw);
  if (kind === 'offer') {
    const list = rec(row.list_pricing_rules);
    return Object.hasOwn(list, day) && list[day] !== null && list[day] !== undefined;
  }
  const tier = rec(rec(rec(row.pricing).price_tiers)[day]);
  return typeof tier.list_price === 'string' && tier.list_price !== '';
}

/** What the account's code does to one term of a stock row. The price is the code's already; where the listing's own offer is
 *  cheaper today, the tier's `list_price` is the renewal, with the code taken off. null: no code, or it lowers nothing here. */
function codeOf(sale: commerceRules.RentalSale | null, raw: unknown, day: string, priceCents: number | null): TermCode | null {
  const listCents = sale?.listCents[day];
  if (!sale || listCents === undefined || priceCents === null) return null;
  const today = !onSale('stock', raw, day);
  const renewCents = today ? priceCents : commerceRules.market.centsFromUsdString(rec(rec(rec(rec(raw).pricing).price_tiers)[day]).list_price);
  return renewCents !== null && listCents > renewCents ? { percentOff: sale.percentOff, listCents, renewCents, today, name: sale.code } : null;
}

/** A normalised core row as the page's listing. Terms come from the row's own quotes. */
function toListing(r: commerceRules.MarketRow, raw: unknown = null): Listing {
  const terms: Term[] = [];
  const lowered = r.kind === 'stock' ? commerceRules.parseRentalSale(raw) : null;
  for (const day of r.days) {
    const q = commerceRules.quoteFor(r, day);
    if (!q || q.totalCents === null) continue;
    const code = codeOf(lowered, raw, day, q.priceCents);
    terms.push({ days: Number(day), priceCents: q.priceCents, feeCents: q.feeCents, totalCents: q.totalCents, holdDays: q.holdDays, ...(onSale(r.kind, raw, day) ? { sale: true } : {}), ...(code ? { code } : {}) });
  }
  const alt = r.kind === 'stock' ? otherModel(raw, r.model ?? '') : undefined;
  return {
    id: r.id ?? `${r.kind}-${r.seq}`,
    kind: r.kind,
    name: r.name ?? '',
    country: (r.country ?? '').toUpperCase(),
    city: listingRules.cityHere(r.city, r.country),
    datacenter: r.datacenter ?? '',
    cpu: r.model ?? '',
    ...(alt ? { cpuAlt: alt } : {}),
    featured: r.featured,
    stockLeft: r.stockLeft,
    deliveryHours: r.deliveryHours,
    setupMinutes: r.setupMinutes,
    cores: r.cores,
    threads: r.threads,
    ramGb: r.ramGb,
    ramType: r.ramType ?? '',
    diskGb: r.diskGb,
    diskSummary: r.diskSummary ?? '',
    diskTypes: diskTypesOf(rawDisks(raw), r.diskSummary ?? ''),
    disks: r.disks,
    ramMhz: r.ramMhz,
    region: r.region ?? '',
    ipv6: r.ipv6,
    isVm: r.isVm,
    category: r.category,
    bandwidthMbps: r.bandwidthMbps,
    trafficTb: r.trafficTb,
    trafficUnlimited: r.trafficUnlimited,
    ipv4: r.ipv4Count,
    cpuScore: r.cpuScore,
    cpuScoreType: r.cpuScoreType,
    terms,
  };
}
