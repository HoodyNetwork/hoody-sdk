// listing-facts.ts: everything a bare-metal listing says about itself, in one ordered projection with its words, so
// the Market (row, card, inspector) and Billing's rent/reserve checkout show the same facts and can never disagree.
// Pure: no DOM, no network. A value the row left out comes back as NOT_LISTED, never dropped and never shown as 0;
// only the CPU score (stock rows with a benchmark) and the stock count (offers the rail counts) appear when present.
// Sizes go through the kit: disks by formatStorage (1,000 GB and up read in TB), memory by formatMemory (1,024 GB and
// up). The labels and value words are
// listing-facts.strings.en.json; both pages read them from here.
import { formatMemory, formatNumber, formatStorage, keepUnits } from '../kit/format';
import { makeT } from '../kit/strings';
import type { MarketDisk, MarketRow } from './commerce-pure';
import words from './listing-facts.strings.en.json';

export { words as listingFactWords };

const t = makeT(words);
/** A word key as t() takes it (plural keys by their base name). */
type Key = Parameters<typeof t>[0];

/** What a fact says when the row does not say it. */
export const NOT_LISTED = 'notListed' as const;
export type NotListed = typeof NOT_LISTED;

export type FactKey =
  | 'cpu'
  | 'cores'
  | 'score'
  | 'ram'
  | 'ramType'
  | 'ramSpeed'
  | 'disks'
  | 'diskTotal'
  | 'bandwidth'
  | 'traffic'
  | 'ipv4'
  | 'machine'
  | 'category'
  | 'location'
  | 'delivery'
  | 'setup'
  | 'stockLeft';

export interface ListingFact {
  key: FactKey;
  label: string;
  /** One line, several lines (one per disk group), or NOT_LISTED. */
  value: string | readonly string[] | NotListed;
}

/** The row fields the facts read: core's MarketRow, or a page's own listing with the same names. */
export type FactsInput = Pick<
  MarketRow,
  | 'kind'
  | 'model'
  | 'cores'
  | 'threads'
  | 'cpuScore'
  | 'cpuScoreType'
  | 'ramGb'
  | 'ramType'
  | 'ramMhz'
  | 'disks'
  | 'diskGb'
  | 'diskSummary'
  | 'bandwidthMbps'
  | 'trafficTb'
  | 'trafficUnlimited'
  | 'ipv4Count'
  | 'isVm'
  | 'category'
  | 'datacenter'
  | 'city'
  | 'region'
  | 'country'
  | 'deliveryHours'
  | 'setupMinutes'
  | 'stockLeft'
>;

/** The disk kinds the API names, in its spelling. */
export const DISK_KINDS = ['HDD', 'SSD', 'NVMe', 'SAS'] as const;
const kindOf = (w: string): string => DISK_KINDS.find((d) => d.toLowerCase() === w.trim().toLowerCase()) ?? w.trim();

/** A row's disk groups; a row built without the field (an older or partial row) has none, never a crash. */
const groupsOf = (row: Pick<FactsInput, 'disks'>): readonly MarketDisk[] => (Array.isArray(row.disks) ? row.disks : []);

/** The known kinds a summary names ("2 x 1 TB NVMe" → NVMe). */
function summaryKinds(summary: string | null): string[] {
  const found = new Set<string>();
  for (const w of (summary ?? '').split(/[^A-Za-z]+/)) {
    const k = DISK_KINDS.find((d) => d.toLowerCase() === w.toLowerCase());
    if (k) found.add(k);
  }
  return DISK_KINDS.filter((d) => found.has(d));
}

/** A group's kind; a lone group that names none takes the one kind its row's summary names. */
function groupKind(g: MarketDisk, row: Pick<FactsInput, 'disks' | 'diskSummary'>): string {
  if (g.type) return kindOf(g.type);
  const named = summaryKinds(row.diskSummary);
  return groupsOf(row).length === 1 && named.length === 1 ? (named[0] ?? '') : '';
}

/** "2 × 1 TB NVMe" (a size or kind left out says so); with `detail`, "(PCIe, Samsung PM9A3)" after. */
export function diskGroupLine(g: MarketDisk, row: Pick<FactsInput, 'disks' | 'diskSummary'>, detail = false): string {
  const size = g.gb === null ? t('value.disk.sizeUnknown') : formatStorage(g.gb);
  const type = groupKind(g, row) || t('value.disk.typeUnknown');
  // A count the row did not give is said, never read as one disk.
  const base =
    g.count === null ? t('value.disk.noCount', { size, type, countUnknown: t('value.disk.countUnknown') }) : g.count > 1 ? t('value.disk.group', { count: formatNumber(g.count), size, type }) : t('value.disk.one', { size, type });
  const more = [g.iface, g.model].filter(Boolean).join(', ');
  return detail && more ? `${base} (${more})` : base;
}

/** The disks on one line, for a row or card: every group joined ("2 × 1 TB NVMe + 2 × 8 TB HDD"), else the total and the kinds. */
export function disksLine(row: Pick<FactsInput, 'disks' | 'diskSummary' | 'diskGb'>): string {
  const groups = groupsOf(row);
  if (groups.length > 0) return groups.map((g) => diskGroupLine(g, row)).join(' + ');
  return [row.diskGb === null ? '' : formatStorage(row.diskGb), ...summaryKinds(row.diskSummary)].filter(Boolean).join(' ');
}

/**
 * How a whole machine's disks come set up, for the RAID 0 note beside its storage; null when there is no layout to tell:
 * a virtual machine, one drive, or a drive set the row does not give whole (a group with no count, a summary part that
 * names neither a size nor a kind). Bare metal is delivered with its disks joined as RAID 0; RAID 1 (mirrored) is set
 * up on request. `drives` is how many drives the row lists. `pair`: exactly two drives of one group whose size is
 * given, where a mirror keeps half the space; any other set says nothing about the space. `solid`: the drives' kinds
 * when every one is known and is SSD or NVMe ('SSD', 'NVMe' or 'SSD/NVMe'), else null: only then does the note call
 * them reliable SSD or NVMe drives.
 */
export interface DiskLayout {
  raid: 0;
  drives: number;
  pair: boolean;
  solid: 'SSD' | 'NVMe' | 'SSD/NVMe' | null;
}

const SOLID: readonly string[] = ['SSD', 'NVMe'];
const SIZE = /(\d+(?:[.,]\d+)?)\s*(?:GB|TB|G|T)\b/i;

/** A summary's parts ("2 x 1 TB NVMe + 2 x 8 TB HDD", "2x NVMe"), each with its drive count (1 when it names none),
 *  whether it names a size, and its kinds; null when a part names neither a size nor a kind (not a drive group). */
function summaryParts(summary: string | null): { count: number; sized: boolean; kinds: string[] }[] | null {
  const out: { count: number; sized: boolean; kinds: string[] }[] = [];
  // Parts split on "+", "/", ";", "and" and a comma followed by a space ("1,92 TB" keeps its decimal comma).
  for (const raw of (summary ?? '').split(/\s*(?:\+|\/|;|,\s|\band\b)\s*/i)) {
    const part = raw.trim();
    if (!part) continue;
    const m = /^(\d+)\s*[x×]/i.exec(part);
    const size = SIZE.exec(m ? part.slice(m[0].length) : part);
    const sized = size !== null && Number((size[1] ?? '').replace(',', '.')) > 0;
    const kinds = summaryKinds(part);
    // A part with no kind and no size above zero, or a size that is not a drive's ("1 TB total"), is not a drive group.
    if ((!sized && kinds.length === 0) || /\b(?:total|usable|raw|free|backup|storage)\b/i.test(part)) return null;
    out.push({ count: m ? Number(m[1]) : 1, sized, kinds });
  }
  return out;
}

/** Describes the disks present in a server or virtual machine listing. */
export function diskLayout(row: Pick<FactsInput, 'disks' | 'diskSummary' | 'isVm'>): DiskLayout | null {
  if (row.isVm === true) return null;
  const groups = groupsOf(row);
  let parts: { count: number; sized: boolean; kinds: string[] }[] | null;
  if (groups.length > 0) {
    // A group whose count the row does not give: how many drives there are is not known, so nothing is said.
    if (groups.some((g) => g.count === null || !Number.isInteger(g.count) || g.count < 1)) return null;
    // A group's own type only: the summary may name one kind for a set of mixed drives, so it never fills a type in.
    parts = groups.map((g) => ({ count: g.count as number, sized: g.gb !== null && g.gb > 0, kinds: g.type ? [groupKind(g, row)].filter(Boolean) : [] }));
  } else {
    parts = summaryParts(row.diskSummary);
  }
  if (!parts) return null;
  const drives = parts.reduce((n, p) => n + p.count, 0);
  if (!Number.isFinite(drives) || drives < 2) return null;
  const kinds = new Set(parts.flatMap((p) => p.kinds));
  const known = parts.every((p) => p.kinds.length > 0) && [...kinds].every((k) => SOLID.includes(k));
  const solid = !known ? null : kinds.size > 1 ? 'SSD/NVMe' : kinds.has('SSD') ? 'SSD' : 'NVMe';
  const one = parts.length === 1 ? parts[0] : undefined;
  return { raid: 0, drives, pair: one !== undefined && one.count === 2 && one.sized, solid };
}

/** The machine in words, for a support ticket about it: its processor, its disks and its place ("AMD Ryzen 9 5950X ·
 *  2 × 512 GB NVMe · Falkenstein, Germany"); a part the row does not give is left out. */
export function machineLine(row: Pick<FactsInput, 'model' | 'disks' | 'diskSummary' | 'diskGb' | 'city' | 'region' | 'country'>): string {
  return [row.model ?? '', disksLine(row), locationLine(row)].map((x) => x.trim()).filter(Boolean).join(' · ');
}

/** The memory on one line, for a row or card: "128 GB DDR4 ECC"; the size alone when the row names no type. */
export function ramLine(row: Pick<FactsInput, 'ramGb' | 'ramType'>): string {
  return [row.ramGb === null ? '' : formatMemory(row.ramGb), row.ramType ?? ''].filter(Boolean).join(' ');
}

/** The processor's size on one line, for a row or card: "16 cores · 32 threads"; the cores alone when the row gives no
 *  thread count; the threads alone ("8 threads") when it gives no cores; '' when it gives neither. The detail's Cores
 *  fact says the same. */
export function coresLine(row: Pick<FactsInput, 'cores' | 'threads'>): string {
  if (row.cores === null) return row.threads === null ? '' : keepUnits(t('value.threadsOnly', { threads: formatNumber(row.threads) }));
  return row.threads !== null ? keepUnits(t('value.coresThreads', { cores: formatNumber(row.cores), threads: formatNumber(row.threads) })) : formatNumber(row.cores);
}

/** "500 Mbit/s" below 1 Gbit/s; from 1 Gbit/s up in Gbit/s with at most one decimal: "1 Gbit/s", "2.5 Gbit/s",
 *  "10 Gbit/s". */
export function bandwidthLine(mbps: number): string {
  return keepUnits(mbps >= 1000 ? t('value.gbps', { n: formatNumber(Math.round(mbps / 100) / 10) }) : t('value.mbps', { n: formatNumber(mbps) }));
}

/** Where the machine is, each place once: "Singapore", "Falkenstein, Germany", "Ashburn, Virginia, United States".
 *  The city, then the region only when it is neither the city nor the country, then the country's name. A datacenter
 *  code ("sgp1") is never shown: it names nothing a customer can place. '' when the row says nowhere. */
export function locationLine(row: Pick<FactsInput, 'city' | 'region' | 'country'>): string {
  const same = (a: string, b: string) => a.toLocaleLowerCase('en') === b.toLocaleLowerCase('en');
  const code = (row.country ?? '').trim();
  const country = code ? countryName(code) : '';
  const city = (row.city ?? '').trim();
  const region = (row.region ?? '').trim();
  // A region that only repeats the city or the country (its code or its name, in any case) adds nothing.
  const regionSays = region !== '' && ![city, code, country].some((x) => x !== '' && same(x, region));
  const out: string[] = [];
  for (const p of [city, regionSays ? region : '', country]) if (p && !out.some((x) => same(x, p))) out.push(p);
  return out.join(', ');
}

/** A listing delivered right after payment: the stock rail (its delivery is the API's constant 0). Offers are reserved. */
export const isInstant = (row: Pick<FactsInput, 'kind'>): boolean => row.kind === 'stock';

/** A country's English name from its ISO code, falling back to the code. */
export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

/** A word for `k` from a fixed table, by own key only: a row's "__proto__" or "toString" finds nothing. */
const own = (table: Readonly<Record<string, Key>>, k: string | null): Key | null => (k !== null && Object.hasOwn(table, k) ? (table[k] as Key) : null);

const SCORE_LABELS: Record<string, Key> = {
  geekbench_multi: 'fact.score.geekbench_multi',
  geekbench_single: 'fact.score.geekbench_single',
  passmark: 'fact.score.passmark',
};

const CATEGORY_WORDS: Record<string, Key> = {
  compute: 'value.category.compute',
  memory: 'value.category.memory',
  storage: 'value.category.storage',
  general: 'value.category.general',
  gpu: 'value.category.gpu',
};

function deliveryValue(row: Pick<FactsInput, 'kind' | 'deliveryHours'>): string | NotListed {
  if (isInstant(row)) return t('promise.label');
  const h = row.deliveryHours;
  if (h === null || !Number.isFinite(h) || h < 0) return NOT_LISTED;
  return h < 48 ? t('value.delivery.hours', { count: Math.max(1, Math.round(h)) }) : t('value.delivery.days', { count: Math.round(h / 24) });
}

/** Every fact of a listing, in the order a person weighs them. */
export function listingFacts(row: FactsInput): ListingFact[] {
  const f = (key: FactKey, value: ListingFact['value'], label = t(`fact.${key}`)): ListingFact => ({ key, label, value });
  const or = <V>(v: V | null | undefined | '', show: (v: V) => string): string | NotListed => (v === null || v === undefined || v === '' ? NOT_LISTED : show(v as V));
  const out: ListingFact[] = [
    f('cpu', or(row.model, (m) => m)),
    f('cores', or(coresLine(row), (s) => s)),
  ];
  if (row.cpuScore !== null) out.push(f('score', formatNumber(row.cpuScore), t(own(SCORE_LABELS, row.cpuScoreType?.toLowerCase() ?? null) ?? 'fact.score')));
  const groups = groupsOf(row);
  const disks: ListingFact['value'] =
    groups.length > 1 ? groups.map((g) => diskGroupLine(g, row, true)) : groups[0] ? diskGroupLine(groups[0], row, true) : row.diskSummary || NOT_LISTED;
  out.push(
    f('ram', or(row.ramGb, formatMemory)),
    f('ramType', or(row.ramType, (s) => s)),
    f('ramSpeed', or(row.ramMhz, (n) => keepUnits(t('value.mhz', { n: formatNumber(n) })))),
    f('disks', disks),
    f('diskTotal', or(row.diskGb, formatStorage)),
    f('bandwidth', or(row.bandwidthMbps, bandwidthLine)),
    f('traffic', row.trafficUnlimited ? t('value.unlimited') : or(row.trafficTb, (n) => keepUnits(t('value.tb', { n: formatNumber(n) })))),
    f('ipv4', or(row.ipv4Count, formatNumber)),
    // No IPv6 fact: IPv6 is not part of Hoody, so a listing never says whether it has it.
    f('machine', typeof row.isVm !== 'boolean' ? NOT_LISTED : t(row.isVm ? 'value.vm' : 'value.whole')),
    f('category', or(own(CATEGORY_WORDS, row.category), (k) => t(k))),
    f('location', or(locationLine(row), (s) => s)),
    f('delivery', deliveryValue(row)),
  );
  // One in stock is ready within the time its delivery promises: no setup comes after it.
  if (!isInstant(row)) out.push(f('setup', or(row.setupMinutes, (n) => t('value.setup', { count: n }))));
  if (row.stockLeft !== null) out.push(f('stockLeft', row.stockLeft > 0 ? formatNumber(row.stockLeft) : t('value.stockLeft.none')));
  return out;
}

/** A fact's value as text: NOT_LISTED in words, several lines joined by the caller's separator. */
export const factText = (v: ListingFact['value'], sep = '\n'): string => (v === NOT_LISTED ? t('fact.notListed') : typeof v === 'string' ? v : v.join(sep));

/** The instant-delivery promise: the footnote under a list ("*Usually ready…") and the checkout's review line. */
export const instantPromise = {
  label: t('promise.label'),
  /** The label in a list row's Delivery cell ("Instant*"): the same asterisk, the footnote over the list explains it. */
  short: t('promise.short'),
  footnote: t('promise.footnote', { promise: t('promise.body') }),
  review: t('promise.review', { promise: t('promise.body') }),
} as const;
