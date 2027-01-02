// The server list and the dates on the wallet use the same billing facts. An order
// describes delivery. Only the account's current rental can price an extension.
import { listingRules, savedServerName, serverDisplay, serverDisplays, rentalPresentation, type ServerPresentation, stringOrEmpty } from '@core';
import type { KindsRead, ServerKinds } from './data';
import { blockOf, choicesOf, rentalOf, serverDisplayName, shortBy, type ExtendRental } from './extend-logic';
import type { MetalRenew } from './renew-logic';
import { cents, day, subRows, type SubRow } from './logic';
import type { Beside } from './domains.pure';
import { missingOf } from './parts/Statement.pure';
import type { RawPlan, RawSub, RawUsage, Word } from './types';

const hex = /^[a-f0-9]{24}$/i;
const record = (x: unknown): Record<string, unknown> =>
  x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : {};

export interface RentalServer {
  presentation?: ServerPresentation;
  serverId: string;
  name: string;
  country: string | null;
  place: string | null;
  kind: 'free' | 'metal' | 'unpriced';
  rental: ExtendRental | null;
  /** The server is on hold. A rental carries its own status; this is for a free server, which has no rental. */
  held?: boolean;
  /** Its disks together in GB, and the speed of its network in Mbit/s; absent where the list does not tell. */
  diskGb?: number;
  mbps?: number;
}
const above0 = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : undefined);

/** Preserve servers with missing billing fields. A free tier doesn't need a rental
 * end or even a rental id. A malformed list cannot establish an empty account. */
export function rentalServers(raw: unknown): KindsRead {
  const { data, total } = record(raw);
  const kinds: ServerKinds = {};
  const servers: RentalServer[] = [];
  let free: KindsRead['free'] = null;
  let freeUsed: number | undefined;
  if (!Array.isArray(data)) return { kinds, free, servers, incomplete: true };
  let incomplete = total !== undefined && total !== data.length;
  for (const item of data) {
    const x = record(item);
    const s = record(x.server);
    const id = stringOrEmpty(s.id) || stringOrEmpty(x.server_id);
    if (!hex.test(id) || (x.server_id != null && x.server_id !== id)) {
      incomplete = true;
      continue;
    }
    if (['expired', 'terminated', 'released'].includes(stringOrEmpty(x.status))) continue;
    const cap = record(s.computer_capacity);
    const capacity = typeof cap.used === 'number' && typeof cap.max === 'number';
    const isFree = x.is_free_tier === true || (x.is_free_tier === undefined && capacity);
    if (isFree && !free) {
      const max = typeof cap.max === 'number' && Number.isSafeInteger(cap.max) && cap.max > 0 ? cap.max : null;
      free = { max };
      if (max !== null && typeof cap.used === 'number' && Number.isSafeInteger(cap.used) && cap.used >= 0 && cap.used <= max) freeUsed = cap.used;
    }
    // A VM with no subscription in this read must never be sold an extension.
    kinds[id] = isFree ? 'free' : s.is_vm === true ? 'paid' : 'bare_metal';
    const metal = s.is_vm === false && !isFree && (x.is_free_tier === false || x.is_free_tier === undefined);
    const rental = metal && x.id !== id && (x.status === 'active' || x.status === 'hold') ? rentalOf(item) : null;
    const country = stringOrEmpty(s.country);
    const specs = record(s.specs);
    const diskGb = above0(record(specs.disks).total_gb ?? specs.disk_gb), mbps = above0(record(specs.network).bandwidth_mbps);
    servers.push({
      serverId: id,
      presentation: { ...rentalPresentation(item), kind: isFree ? 'free' : metal ? 'dedicated' : rentalPresentation(item).kind },
      name: serverDisplayName(item),
      country: /^[a-z]{2}$/i.test(country) ? country : null,
      place: listingRules.cityHere(s.city, s.country).slice(0, 200) || null,
      kind: isFree ? 'free' : metal ? 'metal' : 'unpriced',
      rental,
      ...(isFree && x.status === 'hold' ? { held: true } : {}),
      ...(diskGb ? { diskGb } : {}),
      ...(mbps ? { mbps } : {}),
    });
  }
  return { kinds, free, freeUsed, servers, incomplete };
}

/** `stopAt`: not renewed, and its computers still run until then (the API's hold_stop_at). */
export type PlanRow = SubRow & { kind: 'plan'; unknownSetting: boolean; short: number; stopAt?: string };
type OtherRow = Pick<SubRow, 'id' | 'host' | 'country' | 'place' | 'tone' | 'chip' | 'dates' | 'price' | 'priceCents' | 'paidThrough'> & {
  kind: RentalServer['kind'];
  rentalId: string | null;
  short: number;
  /** A dedicated rental's automatic renewal (renew-logic.ts); null: the API sends none, so it renews only by hand. */
  renew: MetalRenew | null;
  /** Auto-renew is on but nothing is scheduled and no new price waits (its term is no longer priced). */
  paused: boolean;
};
export type ServerRow = PlanRow | OtherRow;

function otherRow(s: RentalServer, spendable: number | null, now: number): OtherRow {
  const { serverId, name, kind, country, place, rental } = s;
  const choice = rental && !blockOf(rental, now) ? choicesOf(rental, now)[0] : undefined;
  const hold = rental?.status === 'hold' || (kind === 'free' && s.held === true);
  const ended = rental && rental.endMs <= now;
  const renew = kind === 'metal' && rental?.renew ? rental.renew : null;
  // On, scheduled and with nothing to accept: the row says when the wallet pays and how much, every term after.
  const renewing = !!renew && renew.on && !renew.needsConfirm && renew.nextAt !== null && !hold && !ended;
  // On, but nothing is scheduled and no new price waits (its term is no longer priced): renewal is paused, nothing is
  // charged, and the row says so instead of a price.
  const paused = !!renew && renew.on && !renew.needsConfirm && renew.nextAt === null && !hold && !ended;
  // The API's own renewal term and price, on or off (off: what turning it on would renew for). The row shows it while
  // the API reports the switch, so turning it on approves exactly what was shown.
  const renewPrice = renew && renew.priceCents !== null && renew.termDays !== null && !paused
    ? { cents: renew.priceCents, word: { k: 'servers.renewPrice', v: { count: renew.termDays, price: cents(renew.priceCents) } } as Word }
    : null;
  // The day the money leaves: the first wallet attempt, a day before the end. Once it has passed (the API retries until the
  // end), the end date.
  const attemptMs = renew?.nextAt ? Date.parse(renew.nextAt) : NaN;
  const renewDate = renewing && rental ? (attemptMs > now ? renew.nextAt! : rental.rentalEnd) : null;
  const dates: Word | null = renewDate
    ? { k: 'servers.renewsOn', v: { date: day(renewDate)! } }
    : rental
      ? { k: ended ? 'servers.ended' : 'servers.ends', v: { date: day(rental.rentalEnd)! } }
      : null;
  // What the next payment from the wallet is: the renewal where the API reports one, else the shortest extension. A held
  // rental is brought back only by an extension (the API reports no renewal price for it): its price and shortfall stay.
  const byRenewal = !!renew && !hold;
  const due = byRenewal ? (renewPrice ? renewPrice.cents : undefined) : choice?.cents;
  return {
    id: rental ? 'rental-' + rental.id : 'server-' + serverId,
    host: name || serverDisplay({ kind: kind === 'metal' ? 'dedicated' : kind === 'free' ? 'free' : 'server', city: place ?? '' }).label,
    country, place, kind,
    rentalId: rental?.id ?? null,
    paidThrough: rental?.rentalEnd ?? null,
    dates,
    chip: { k: hold ? 'subs.chipOnHold' : renew && !ended ? 'subs.chipActive' : rental ? 'servers.manual' : kind === 'free' ? 'plans.free' : 'servers.unknown' },
    tone: hold || ended || renew?.needsConfirm || paused ? 'warn' : 'neutral',
    priceCents: due ?? (kind === 'free' ? 0 : null),
    price: byRenewal ? (renewPrice?.word ?? null) : choice ? { k: 'servers.extension', v: { count: choice.days, price: cents(choice.cents) } } : null,
    short: due !== undefined && !renew?.needsConfirm ? shortBy(due, spendable) : 0,
    renew,
    paused,
  };
}

/** Deduplicate across sources by server identity. Usage can supply a missing
 * name or a read-only row, never a charge, a renewal setting or a write target. */
export function inventory(
  subs: readonly RawSub[],
  plans: readonly RawPlan[] | undefined,
  rentals: readonly RentalServer[],
  usage: RawUsage | undefined,
  spendable: number | null,
  now: number,
  /** What else the same wallet pays (domains). */
  beside?: Beside,
) {
  const names = new Map<string, string>();
  const list = usage?.servers;
  let usageIncomplete = !Array.isArray(list) || usage?.truncated === true;
  if (Array.isArray(list)) {
    for (const entry of list) {
      const server = entry?.server;
      if (typeof server?.id !== 'string' || !hex.test(server.id)) {
        usageIncomplete = true;
        continue;
      }
      names.set(server.id, savedServerName(server.display_name));
    }
  }
  for (const server of rentals) {
    if (server.presentation?.display) names.set(server.serverId, server.presentation.display);
  }
  const byId = new Map(subs.map((s) => [s.id, s]));
  const planRows: PlanRow[] = subRows(subs, plans, now).map((r) => {
    const sub = byId.get(r.id)!;
    const unknownSetting = (sub.state === 'active' || sub.state === 'provisioning') && !r.renewable;
    const charge = sub.terms === undefined ? r.priceCents : sub.terms?.renewal?.chargeCents;
    // A rename refreshes the subscription while usage keeps its own cadence. Only fill a missing name.
    const name = r.unnamed && r.serverId && !['terminated', 'host_wiped', 'delivery_failed'].includes(sub.state) ? names.get(r.serverId) : null;
    return {
      ...r,
      ...(name ? { host: name, unnamed: false } : {}),
      kind: 'plan', unknownSetting,
      priceCents: r.renewable ? charge ?? null : r.priceCents,
      priceTag: unknownSetting ? null : r.priceTag,
      dates: unknownSetting && r.dates ? { k: 'subs.paidUntil', v: r.dates.v } : r.dates,
      short: r.renewable && charge != null ? shortBy(charge, spendable) : 0,
      ...(r.stopSoon && sub.hold_stop_at ? { stopAt: sub.hold_stop_at } : {}),
    };
  });
  const seen = new Set(planRows.map((r) => r.serverId));
  const rows: ServerRow[] = [...planRows];
  const others = rentals.filter((s) => !seen.has(s.serverId));
  const labels = serverDisplays(others.map((s) => ({ ...s.presentation, id: s.serverId,
    display: s.presentation?.display || names.get(s.serverId) || (!s.presentation ? savedServerName(s.name) : '') })));
  for (const [i, s] of others.entries()) {
    if (seen.has(s.serverId)) continue;
    seen.add(s.serverId);
    rows.push(otherRow({ ...s, name: labels[i]!.label, place: labels[i]!.includesCity ? null : s.place }, spendable, now));
  }
  const unmatched = [...names].filter(([id]) => !seen.has(id)).map(([id, display]) => ({ id, display }));
  serverDisplays(unmatched).forEach(({ label }, i) => {
    rows.push(otherRow({ serverId: unmatched[i]!.id, name: label, kind: 'unpriced', rental: null, country: null, place: null }, null, now));
  });
  // Each server alone may be covered while all of them together are not.
  const missing = missingOf(rows, spendable, now, beside);
  return { rows: rows.map((r) => (missing.has(r.id) ? { ...r, short: missing.get(r.id)! } : r)), planRows, usageIncomplete };
}

// A dedicated server may renew before its rental ends. After that attempt
// the row names the end date instead, until the next rentals read.
export function serverDate(row: ServerRow, now: number): number {
  if (row.kind === 'plan' && row.pay && row.deleteAt) return Date.parse(row.deleteAt);
  if (row.kind === 'metal' && row.dates?.k === 'servers.renewsOn' && row.renew?.nextAt) {
    const at = Date.parse(row.renew.nextAt);
    if (at > now) return at;
  }
  return row.paidThrough ? Date.parse(row.paidThrough) : Number.MAX_SAFE_INTEGER - 1;
}

/** Default order for the kit table. Unpaid and stopped servers precede
 * deadlines, with the earliest date first and free servers last. */
export function attention(row: ServerRow, now = Date.now()): number {
  if (row.kind === 'plan' && (row.stopSoon || row.unknownSetting || (row.renewOn && row.short > 0))) return 0;
  if (row.kind === 'metal' && row.renew?.on && row.short > 0) return 0;
  if ((row.kind === 'plan' && row.pay) || (row.kind !== 'plan' && row.chip.k === 'subs.chipOnHold') || (row.kind === 'metal' && row.tone === 'warn')) return 0;
  if (row.kind === 'free') return Number.MAX_SAFE_INTEGER;
  // An ended plan keeps its old paid-through date; it needs nothing, so it goes after every live deadline.
  if (row.kind === 'plan' && row.tone === 'muted') return Number.MAX_SAFE_INTEGER - 1;
  return serverDate(row, now);
}
