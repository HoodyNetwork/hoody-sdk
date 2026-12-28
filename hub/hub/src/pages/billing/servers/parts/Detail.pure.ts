// A listing's inspector words, shared by the web and the terminal (split out of Detail.tsx so the terminal build shares
// them): the delivery sentence, the line under the title, the four-fact summary and the grouped detail.
import { countryFlag, flagged, formatNumber, keepUnits, type Stat } from '@kit';
import { listingRules } from '@core';
import { type Listing, buyable, delivery, factsOf } from '../logic';
import type { T } from './words';

export function deliveryLine(t: T, l: Listing): string {
  const d = delivery(l.deliveryHours);
  const base = d.k === 'now' ? listingRules.instantPromise.review : d.k === 'hours' ? t('delivery.line.hours', { n: d.n, count: d.n }) : d.k === 'days' ? t('delivery.line.days', { n: d.n }) : t('delivery.line.unknown');
  return l.setupMinutes !== null && d.k !== 'unknown' ? `${base} ${t('delivery.line.setup', { n: l.setupMinutes })}` : base;
}

/** "🇩🇪 Falkenstein, Saxony, Germany · instant delivery*": the line under the inspector title. The place is said once
 *  (core's locationLine: no datacenter code), then when the machine arrives. The listing's server name is not shown.
 *  The flag is a picture of the country; where countryFlag gives the bare code instead (the terminal's "DE"), the code
 *  is left out, since the country's name follows. */
export function placeLine(t: T, l: Listing): string {
  return placeLines(t, l)[0] ?? '';
}

/** The line under the title, longest first, for a header with too little room for the whole line (a short terminal):
 *  the whole line; without the region; then the place alone without the delivery (the order block says it). A place
 *  that is only its region keeps the region: dropping it would leave no place at all. */
export function placeLines(t: T, l: Listing): string[] {
  const d = delivery(l.deliveryHours);
  const when = d.k === 'now' ? t('header.delivery.now') : d.k === 'hours' ? t('header.delivery.hours', { n: d.n, count: d.n }) : d.k === 'days' ? t('header.delivery.days', { n: d.n }) : t('header.delivery.unknown');
  // The terminal's flag is the bare code: left out there, the country's name follows.
  const mark = /^[A-Za-z]{2}$/.test(countryFlag(l.country)) ? '' : l.country;
  const placeOf = (region: string) => {
    const where = listingRules.locationLine({ city: l.city || null, region: region || null, country: l.country || null });
    return where ? flagged(mark, where) : '';
  };
  const line = (place: string) => (place ? t('header.meta', { place, delivery: when }) : when);
  const whole = placeOf(l.region);
  const short = placeOf('') || whole;
  const out = [line(whole), line(short), short].filter((x) => x !== '');
  return out.filter((x, i) => out.indexOf(x) === i);
}

type Value = string | readonly string[];

/** The listing's facts by key, the ones it does not give left out (a "Not listed" row says nothing). */
function known(l: Listing): Map<listingRules.ListingFact['key'], { label: string; value: Value }> {
  const out = new Map<listingRules.ListingFact['key'], { label: string; value: Value }>();
  for (const f of listingRules.listingFacts(factsOf(l))) if (f.value !== listingRules.NOT_LISTED) out.set(f.key, { label: f.label, value: f.value as Value });
  return out;
}

const text = (v: Value | undefined): string => (v === undefined ? '' : typeof v === 'string' ? v : v.join(' + '));

/** The four facts that decide, at the top of the inspector: CPU, memory, storage, bandwidth. The place is the line
 *  under the title, so it is not a box here. A fact the listing does not give has no box. */
export function summaryStats(t: T, l: Listing): Stat[] {
  const f = known(l);
  const out: Stat[] = [];
  // "16 / 32 cores / threads" whenever both are given (also "8 / 8"); the cores or the threads alone, named.
  if (l.cores !== null && l.threads !== null) out.push({ label: t('stat.cpu'), value: `${formatNumber(l.cores)} / ${formatNumber(l.threads)}`, detail: t('stat.coresThreads') });
  else if (l.cores !== null) out.push({ label: t('stat.cpu'), value: formatNumber(l.cores), detail: t('stat.cores') });
  else if (l.threads !== null) out.push({ label: t('stat.cpu'), value: formatNumber(l.threads), detail: t('stat.threads') });
  if (f.has('ram')) out.push({ label: t('stat.memory'), value: text(f.get('ram')?.value), detail: l.ramType || undefined });
  const { value, caption } = storageOf(l);
  if (value) out.push({ label: t('stat.storage'), value, detail: caption || undefined });
  if (l.bandwidthMbps !== null) {
    const traffic = l.trafficUnlimited ? t('stat.traffic.unlimited') : l.trafficTb !== null ? keepUnits(t('stat.traffic.tb', { n: formatNumber(l.trafficTb) })) : undefined;
    out.push({ label: t('stat.bandwidth'), value: listingRules.bandwidthLine(l.bandwidthMbps), detail: traffic });
  }
  return out;
}

/** The storage, each size said once. `value` is the total ("1,000 GB"), or the drives when no total is given.
 *  `drives` is the drive line ("2 × 512 GB NVMe"; with no disk groups, the listing's own summary, which keeps the drive
 *  count: "2 x 1 TB NVMe"). `caption` is what the drives add under the value: the whole line, or only the kind ("SSD")
 *  when one drive is the whole total. `disksRow` is false when the summary box already says everything the drive line
 *  does (one drive of the total's size, or a line equal to the total), so the Disks row would only repeat it. */
function storageOf(l: Listing): { value: string; drives: string; caption: string; disksRow: boolean } {
  const total = l.diskGb === null ? '' : text(known(l).get('diskTotal')?.value);
  // The listing's own summary has plain spaces and the total has not (keepUnits): the two are compared below.
  const drives = l.disks.length > 0 ? listingRules.disksLine(factsOf(l)) : keepUnits(l.diskSummary.trim());
  const value = total || drives;
  const oneDrive = l.disks.length === 0 || (l.disks.length === 1 && (l.disks[0]?.count ?? 1) === 1);
  // A summary-only listing may name its one drive with a count ("1 x 480 GB SAS"): compared without it.
  const one = l.disks.length === 0 && !drives.includes('+') ? drives.replace(/^1\s*[x×]\s*/i, '') : drives;
  const said = oneDrive && (one === value || one.startsWith(`${value} `));
  const caption = one === value ? '' : said ? one.slice(value.length + 1) : drives;
  return { value, drives, caption, disksRow: drives !== '' && !said };
}

/** "Left in stock 2" (core's fact; "None left" at 0), for the order block, when the listing counts what is left (a
 *  pre-order's stock, or a counted stock row); null when it does not count. */
export function stockLeftFact(l: Listing): { label: string; value: string } | null {
  const f = known(l).get('stockLeft');
  return f && typeof f.value === 'string' ? { label: f.label, value: f.value } : null;
}

/** One detail row: a value, or one line per disk group. `layout`: the row is the disk layout ("RAID 0"), drawn with its
 *  info tip (parts/Raid.tsx). */
export interface SpecRow {
  label: string;
  value: string | readonly string[];
  layout?: listingRules.DiskLayout;
}

/** The machine in words, for a support ticket about it (core's machineLine over the listing's facts). */
export const machineLine = (l: Listing): string => listingRules.machineLine(factsOf(l));

export interface SpecGroup {
  id: 'processor' | 'memory' | 'storage' | 'network' | 'machine';
  title: string;
  items: SpecRow[];
}

/** The full detail in groups, each row merging what one row can say ("128 GB DDR4 ECC", "2 × 512 GB NVMe").
 *  A fact the listing does not give has no row and an empty group is left out. The cores are in the summary only,
 *  the processor's model is the title and the place is the line under it. */
export function specGroups(t: T, l: Listing): SpecGroup[] {
  const f = known(l);
  const facts = factsOf(l);
  const row = (label: string, value: string | readonly string[]): SpecRow | null => (value.length > 0 ? { label, value } : null);
  const keep = (xs: (SpecRow | null)[]): SpecRow[] => xs.filter((x): x is SpecRow => x !== null);
  // The total is the summary's Storage box only. One disk group: "2 × 512 GB NVMe" and its drives ("PCIe, Samsung
  // PM9A1") on a row of their own. Several: one line per group with its drives. None: the listing's own summary.
  const storage: (SpecRow | null)[] =
    l.disks.length > 1
      ? [row(t('row.disks'), l.disks.map((g) => listingRules.diskGroupLine(g, facts, true)))]
      : [
          storageOf(l).disksRow ? row(t('row.disks'), storageOf(l).drives) : null,
          row(t('row.drives'), l.disks.map((g) => [g.iface, g.model].filter(Boolean).join(', ')).filter(Boolean).join('')),
        ];
  // How the disks come set up (RAID 0), for a whole machine with two drives or more: the Storage group's last row.
  const layout = listingRules.diskLayout(facts);
  if (layout) storage.push({ label: t('row.layout'), value: t('raid.zero'), layout });
  const score = f.get('score');
  const groups: SpecGroup[] = [
    { id: 'processor', title: t('group.processor'), items: keep([score ? row(score.label, text(score.value)) : null]) },
    { id: 'memory', title: t('group.memory'), items: keep([row(t('row.ram'), listingRules.ramLine(facts)), row(t('row.ramSpeed'), text(f.get('ramSpeed')?.value))]) },
    { id: 'storage', title: t('group.storage'), items: keep(storage) },
    {
      id: 'network',
      title: t('group.network'),
      items: keep([row(f.get('bandwidth')?.label ?? '', text(f.get('bandwidth')?.value)), row(f.get('traffic')?.label ?? '', text(f.get('traffic')?.value)), row(f.get('ipv4')?.label ?? '', text(f.get('ipv4')?.value))]),
    },
    // The machine, what it is built for, then what a whole machine adds over a plan (wholeMachineRows).
    { id: 'machine', title: t('group.machine'), items: [...keep([row(f.get('machine')?.label ?? '', text(f.get('machine')?.value)), row(f.get('category')?.label ?? '', text(f.get('category')?.value))]), ...wholeMachineRows(t)] },
  ];
  return groups.filter((g) => g.items.length > 0);
}

/** Whether the strip may promise instant delivery: some machine in stock can be rented now (a stock row with no term
 *  to buy does not count). */
export const sellsInstant = (ls: readonly Listing[]): boolean => ls.some((l) => buyable(l) && listingRules.isInstant(l));

/** What a whole machine adds over a plan, as two rows (the inspector's Machine group, the checkout's What you get): no
 *  set number of computers (a rented machine has no computer cap, only its capacity: never a bare "unlimited"), and
 *  virtual machines inside them (KVM needs a whole machine). True of every machine on sale, so never "Not listed". */
export function wholeMachineRows(t: T): { label: string; value: string }[] {
  return [
    { label: t('row.computers'), value: t('why.computers.line') },
    { label: t('why.vms'), value: t('row.vms.value') },
  ];
}

/** Why a whole machine, at a glance, for the strip over the listings: a short title and one short line each. Instant
 *  delivery only while some machine on sale is in stock (`instant`), its line saying that pre-orders take longer.
 *  Each icon is decoration (the title names the point). */
export function whyStats(t: T, instant: boolean): Stat[] {
  return [
    { label: t('why.yours'), value: t('why.yours.line'), icon: 'server' },
    { label: t('why.computers'), value: t('why.computers.line'), icon: 'computer' },
    { label: t('why.vms'), value: t('why.vms.line'), icon: 'hoody-kit' },
    { label: t('why.managed'), value: t('why.managed.line'), icon: 'shield' },
    ...(instant ? [{ label: t('why.instant'), value: t('why.instant.line'), icon: 'clock' as const }] : []),
  ];
}
