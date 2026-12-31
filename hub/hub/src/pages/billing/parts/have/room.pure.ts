// One's servers as machines with room: how many computers each holds, which they are, and the one next step.
import type { RawPlan, RawSub } from '../../types';
import { commerceRules } from '@core';
import { planTermsOf, upgradeCandidates } from '../../logic';
import { type ServerRow, serverDate } from '../../inventory';
import { DAYS } from '../Statement.pure';

export interface Computer { id: string; name: string; serverId: string; color?: string | undefined; /** The technical name of its server ("fra-7"). */ node?: string | undefined }

/** The one thing to do next; null: nothing can be done here now. */
export type Next =
  | { k: 'pay'; retry: boolean }
  /** Its renewal was not paid and its computers still run (commerceRules.stopAhead): the API takes no payment by hand on
   *  that day, it renews by itself once auto-renew is on and the wallet covers it. */
  | { k: 'renew' }
  | { k: 'extend'; rental: string }
  /** Its renewal price went up: nothing renews until the person accepts the new one. `unread`: the API did not say the new
   *  price, so there is nothing to accept yet. */
  | { k: 'accept'; unread?: true }
  | { k: 'funds'; short: number }
  | { k: 'larger'; plan: string }
  | { k: 'elsewhere'; server: string; serverId: string | null }
  | { k: 'another' }
  | { k: 'computer' }
  | null;

export interface Machine {
  row: ServerRow;
  serverId: string | null;
  computers: readonly Computer[];
  /** How many are on it; undefined: not known. */
  used: number | undefined;
  /** The most it takes; null: no fixed number (a whole machine); undefined: not known. */
  max: number | null | undefined;
  /** What still fits, only while it runs and both numbers are known. */
  room: number | null;
  /** The most used part of its Hoody AI, in percent; null: no reading. */
  ai: number | null;
  up: Up;
  next: Next;
  /** Its computers stop soon, and whether its renewal is paid by itself before that is not known: the wallet or the price
   *  could not be read. */
  unsure?: boolean;
  /** The same while the wallet is still being read: nothing is said yet. */
  reading?: boolean;
  /** It falls due after the days the wallet is counted for (Statement.pure DAYS): its `short` knows nothing of what is paid before it. */
  far?: boolean;
}

/** The cheapest plan it can move up to now, or why it can't; null: not known. `cents`: its price for `months`, the
 *  server's own billing term (the API keeps the term in an upgrade); null where a sale decides it or the plan doesn't sell
 *  that term (the window asks the API). */
export type Up =
  | { k: 'to'; plan: string; name: string; cents: number | null; months: number }
  | { k: 'no'; why: 'hold' | 'busy' | 'ended' | 'setting' | 'top' | 'free' | 'metal' }
  | null;

/** The API's own order of refusals: only an active server, with no
 *  change running and inside its paid period, and only to a plan that is on sale and gives it more. */
function upOf(row: ServerRow, sub: RawSub | undefined, plans: readonly RawPlan[], held: boolean, now: number | undefined): Up {
  if (row.kind === 'metal' || row.kind === 'free') return { k: 'no', why: row.kind };
  if (row.kind !== 'plan' || !sub) return null;
  if (held) return { k: 'no', why: 'hold' };
  const gate = commerceRules.upgradeGate(sub, now);
  // Starting again after a payment, or being stopped, is a change that runs; only a new one is still being set up.
  if (gate === 'state') return row.tone === 'busy' ? { k: 'no', why: sub.state === 'provisioning' ? 'setting' : 'busy' } : null;
  if (gate !== 'ok') return { k: 'no', why: gate };
  if (!plans.length || !sub.plan?.resources) return null;
  const p = [...upgradeCandidates(sub, plans)].sort((a, b) => a.price_cents_per_month - b.price_cents_per_month)[0];
  if (!p) return { k: 'no', why: 'top' };
  // A server bought in a sale may keep a reduced price on the new plan, and a code's price is for a new server.
  const own = plans.find((x) => x.family_id === sub.plan?.family_id);
  const inSale = !!own && (sub.plan.price_cents_per_month ?? 0) < (own.sale?.listCentsPerMonth ?? own.price_cents_per_month);
  const months = row.nextTermMonths ?? row.termMonths ?? 1;
  const price = months === 1 ? p.price_cents_per_month : planTermsOf(p).find((x) => x.termMonths === months)?.chargeCents;
  return { k: 'to', plan: p.id, name: p.text?.title?.trim() ?? '', cents: p.sale || inSale ? null : (price ?? null), months };
}

export const serverIdOf = (r: ServerRow, rentals: Readonly<Record<string, string>>): string | null =>
  r.kind === 'plan' ? r.serverId : r.rentalId ? (rentals[r.rentalId] ?? null) : r.id.startsWith('server-') ? r.id.slice(7) : null;

export interface Facts {
  rows: readonly ServerRow[];
  subs: readonly RawSub[];
  plans: readonly RawPlan[];
  /** Every computer of the account; undefined while that is not known. */
  computers: readonly Computer[] | undefined;
  free: { max: number | null; used: number | undefined } | null;
  /** The server of each rental. */
  rentals: Readonly<Record<string, string>>;
  /** What is used of each server's Hoody AI, by server. */
  ai?: Readonly<Record<string, number | null>>;
  /** Plans that have ended are shown as well. */
  ended?: boolean;
  /** Now, for a server that ends soon by itself; without it none counts as ending soon. */
  now?: number;
  /** The wallet could not be read: a `short` of 0 then says nothing. */
  walletUnread?: boolean;
  /** The wallet is still being read. */
  walletReading?: boolean;
}

/** A server that ends by itself within this time is the next thing to decide: afterwards everything on it is deleted. */
const SOON = 7 * 86_400_000;
/** A whole machine nobody extended and that does not renew by itself: it ends on its last day. */
export const endsItself = (r: ServerRow): boolean => r.kind === 'metal' && !!r.rentalId && r.dates?.k === 'servers.ends';

/** Being deleted: nothing new goes on it, and nothing is paid for it. */
const goes = (r: ServerRow): boolean => r.chip.k === 'subs.chipDeleting';

/** Paid, and its setup did not complete: there is nothing to press, but it is no server to put something on either. */
export const setupFailed = (m: Machine): boolean => m.row.chip.k === 'subs.chipSetupFailed';
/** A state this Hub does not know. It has not ended, so it stays in the list. */
export const stateUnknown = (r: ServerRow): boolean => r.chip.k === 'subs.chipUnavailable';
/** On hold, also a free one, which has no payment as its next step. */
const onHold = (m: Machine): boolean => m.row.chip.k === 'subs.chipOnHold' && m.row.tone !== 'busy';
/** It needs the person: everything else can wait. */
export const needsYou = (m: Machine): boolean => m.next?.k === 'pay' || m.next?.k === 'renew' || m.next?.k === 'extend' || m.next?.k === 'accept' || m.next?.k === 'funds' || !!m.unsure || setupFailed(m) || onHold(m);
/** Not renewed: its computers stop within a day. */
export const stopsSoon = (m: Machine): boolean => m.row.kind === 'plan' && m.row.stopSoon;
/** Paid just now: its computers are being started again. */
export const startsAgain = (m: Machine): boolean => m.row.chip.k === 'subs.chipResuming';
/** Its Hoody AI is used up for now. A server that is on hold, or stops soon, has a larger problem. */
export const aiGone = (m: Machine): boolean => (m.ai ?? 0) >= 100 && m.next?.k !== 'pay' && !stopsSoon(m) && m.row.chip.k !== 'subs.chipOnHold';
export const isFull = (m: Machine): boolean => m.room === 0;

/** The first names that fit into one hover, whole: eight at most and 120 characters in all (the kit's hover holds 200). */
export function namesThatFit(names: readonly string[]): string[] {
  const out: string[] = [];
  for (const name of names.slice(0, 8)) {
    if ([...out, name].join(', ').length > 120) break;
    out.push(name);
  }
  return out;
}

/** What waits for the person first, then the full ones, then those with room; Free after the paid ones. */
const rank = (m: Machine): number =>
  m.next?.k === 'pay' || m.next?.k === 'extend' || m.next?.k === 'accept' || m.next?.k === 'renew' || stopsSoon(m) || setupFailed(m) || onHold(m) ? 0 : m.next?.k === 'funds' || startsAgain(m) || m.row.chip.k === 'subs.chipStopping' ? 1 : isFull(m) ? 2 : m.row.kind === 'plan' && m.row.tone === 'muted' ? 6 : m.row.tone === 'busy' ? 5 : m.row.kind === 'free' ? 4 : 3;

/** When its paid time ends. Among those the wallet does not cover, the one that falls due first stands first. */
export const due = (m: Machine): number => Date.parse(('paidThrough' in m.row && m.row.paidThrough) || '') || 8.64e15;

/** A renewal the wallet does not cover yet, with time left. One payment into the wallet solves all of them together, so a list
 *  says it once (lackOf). One whose computers stop soon keeps its own words and button. */
export const uncovered = (m: Machine): boolean => m.next?.k === 'funds' && !stopsSoon(m);
/** What the wallet lacks for all of them: each `short` counts everything paid before it, so the largest is the sum, and its
 *  server is the last one it covers. One that falls due later than the wallet is counted for takes no part in it; where only
 *  such ones are uncovered, the largest is the `least` that is missing. */
export function lackOf(machines: readonly Machine[]): { short: number; last: Machine; least: boolean } | null {
  const most = (far: boolean) => {
    let out: { short: number; last: Machine; least: boolean } | null = null;
    for (const m of machines) if (!!m.far === far && m.next?.k === 'funds' && !stopsSoon(m) && (!out || m.next.short > out.short)) out = { short: m.next.short, last: m, least: far };
    return out;
  };
  return most(false) ?? most(true);
}

export function machinesOf(f: Facts): Machine[] {
  const out = f.rows.filter((r) => f.ended || r.kind !== 'plan' || r.tone !== 'muted' || stateUnknown(r)).map((row): Machine => {
    const serverId = serverIdOf(row, f.rentals);
    const on = serverId ? (f.computers ?? []).filter((c) => c.serverId === serverId) : [];
    const sub = row.kind === 'plan' ? f.subs.find((x) => x.id === row.id) : undefined;
    const limit = sub?.plan?.resources?.max_computers;
    const max = row.kind === 'metal' ? null : row.kind === 'free' ? (f.free?.max ?? undefined) : typeof limit === 'number' && limit > 0 ? limit : undefined;
    // Free states its own use; it counts what the list of computers may not show.
    const used = row.kind === 'free' && f.free?.used !== undefined ? f.free.used : f.computers && serverId ? on.length : undefined;
    const held = row.chip.k === 'subs.chipOnHold' || (row.kind === 'plan' && !!row.pay);
    const runs = !held && !goes(row) && row.chip.k !== 'subs.chipSetupFailed' && !(row.kind === 'plan' && row.stopSoon) && row.tone !== 'busy' && row.tone !== 'muted' && !!serverId;
    return { row, serverId, computers: on, used, max, room: runs && typeof max === 'number' && used !== undefined ? Math.max(0, max - used) : null, ai: serverId ? (f.ai?.[serverId] ?? null) : null, up: upOf(row, sub, f.plans, held, f.now), next: null };
  });
  const roomy = out.filter((m) => (m.room ?? 0) > 0).sort((a, b) => (b.room ?? 0) - (a.room ?? 0))[0];
  const step = (m: Machine): Next => {
    const { row } = m;
    if (goes(row) || setupFailed(m) || (row.kind === 'plan' && row.tone === 'muted')) return null;
    if (row.kind === 'plan' && row.pay) return { k: 'pay', retry: row.pay === 'retry' };
    const near = f.now !== undefined && !!row.paidThrough && Date.parse(row.paidThrough) - f.now < SOON;
    const soon = endsItself(row) && near;
    if (row.kind === 'metal' && row.renew?.needsConfirm && row.chip.k !== 'subs.chipOnHold' && row.dates?.k !== 'servers.ended') return { k: 'accept', ...(row.renew.priceCents === null ? { unread: true as const } : {}) };
    if (row.kind === 'metal' && row.rentalId && (row.tone === 'warn' || soon)) return { k: 'extend', rental: row.rentalId };
    // With auto-renew on and enough in the wallet it is charged by itself within minutes: nothing to press.
    // Where the wallet is short, funds come first: the switch alone would pay nothing (Wallet & usage does the same).
    if (row.kind === 'plan' && row.stopSoon) return row.short > 0 ? { k: 'funds', short: row.short } : row.renewOn ? null : { k: 'renew' };
    // It ends within days and nothing renews it: the switch is the next thing to decide, as an extension is for a rental.
    if (row.kind === 'plan' && near && row.renewable && !row.renewOn && row.tone !== 'busy') return { k: 'renew' };
    if (row.short > 0 && (row.kind === 'plan' ? row.renewOn : row.kind === 'metal' && !!row.renew?.on)) return { k: 'funds', short: row.short };
    // Room (or, with its Hoody AI used up, a larger plan where there is one), or a whole machine without a fixed number: one more computer.
    const up = m.up?.k === 'to' ? m.up : null;
    if (!isFull(m) && !((m.ai ?? 0) >= 100 && up)) return m.room || (m.max === null && m.used !== undefined && row.tone !== 'warn') ? { k: 'computer' } : null;
    if (up) return { k: 'larger', plan: up.plan };
    return roomy ? { k: 'elsewhere', server: roomy.row.host, serverId: roomy.serverId } : { k: 'another' };
  };
  const unsure = ({ row }: Machine): boolean => row.kind === 'plan' && row.stopSoon && row.renewOn && row.short === 0 && (!!f.walletReading || !!f.walletUnread || row.priceCents === null);
  const counted = (f.now ?? Infinity) + DAYS * 86_400_000;
  // Of servers alike: where something is to be decided or paid, what falls due first stands first. Among the others only one that ends
  // by itself in the counted days moves up, so that a short list never hides it.
  const when = (m: Machine): number => (rank(m) < 2 || (endsItself(m.row) && due(m) <= counted) ? due(m) : 8.64e15);
  return out.map((m) => ({ ...m, next: step(m), ...(!unsure(m) ? {} : f.walletReading ? { reading: true } : { unsure: true }), ...(m.row.paidThrough && serverDate(m.row, f.now ?? 0) > counted ? { far: true } : {}) })).map((m, i) => ({ m, i })).sort((a, b) => rank(a.m) - rank(b.m) || when(a.m) - when(b.m) || a.i - b.i).map((x) => x.m);
}
