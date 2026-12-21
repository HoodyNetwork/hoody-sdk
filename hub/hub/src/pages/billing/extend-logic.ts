// Extend rental: the rules of the dialog that adds days to one of the account's bare-metal rentals
// (POST /rentals/{id}/extend), without DOM or network.
//
// What the API says, and what this file reads of it:
//   - GET /rentals lists the account's own rentals. A row's `renewal_pricing_frozen` is the price list of its extensions
//     (days → whole cents), fixed when it was rented: a ceiling, so a later price cut is passed on and a rise is not. It
//     is the list price, never a first-payment discount. A row without it (a token that may not read billing) or with
//     null (no fixed price) offers no extension here: the Hub never guesses a price.
//   - An extension adds days to the rental's current end (rental_end), and must end after now: a rental on hold, whose
//     end has passed, is offered only the lengths that reach past now.
//   - The send carries the end it was shown (expected_rental_end) and the price it was shown (max_charge_cents). The API
//     applies it only while the rental still ends there, so a repeated or late request never extends twice, and it never
//     charges more than that price.
import { serverDisplay, rentalPresentation, commerceRules, stringOrEmpty as str } from '@core';
import { type MetalRenew, renewOf } from './renew-logic';

const HEX24 = /^[0-9a-f]{24}$/i;
const DAY_MS = 86_400_000;
/** The API's bound on one extension (additional_days, 1 to 3650). */
export const EXTEND_DAYS_MAX = 3650;

type Raw = Record<string, unknown> | undefined;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);
const isCents = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

/** One length an extension can be bought for, at the rental's own price for it. */
export interface ExtendTier {
  days: number;
  cents: number;
}

/** One of the account's rentals, as the dialog reads it. */
export interface ExtendRental {
  /** The rental's id (24 hex): the extend route's id. */
  id: string;
  serverId: string;
  /** The server's name, as the API returns it. */
  name: string;
  city: string;
  cc: string;
  /** The rental's state as the API words it (active, hold, expired, terminated...). */
  status: string;
  /** The rental's end exactly as the API returned it: the send's expected_rental_end. */
  rentalEnd: string;
  endMs: number;
  free: boolean;
  /** True: a whole bare-metal machine; false: a slice of a shared host; null: the row does not say. */
  metal: boolean | null;
  /** The extension prices fixed for this rental, shortest first; null when the row gives none (not readable, or none
   *  fixed). An empty list is a price list with no usable entry. */
  tiers: readonly ExtendTier[] | null;
  /** Its automatic renewal (renew-logic.ts renewOf); null or absent: the API sends none, so it renews only by hand. */
  renew?: MetalRenew | null;
}

/** The fixed price list of a rental: whole-day keys within the API's bound, whole non-negative cents. Anything else is
 *  dropped, never read as a price; a value that is not an object is no list (null). */
export function tiersOf(v: unknown): ExtendTier[] | null {
  const o = obj(v);
  if (!o) return null;
  const out: ExtendTier[] = [];
  for (const [k, c] of Object.entries(o)) {
    if (!/^[1-9][0-9]{0,3}$/.test(k)) continue;
    const days = Number(k);
    if (days > EXTEND_DAYS_MAX || !isCents(c)) continue;
    out.push({ days, cents: c });
  }
  return out.sort((a, b) => a.days - b.days);
}

/** Display text shared by the rental, usage and wallet reads. The nested
 * server name is never a routing host, a join key or a change target. */
export function serverDisplayName(row: unknown): string {
  return serverDisplay(rentalPresentation(row)).label;
}

/** One row of GET /rentals, or null when it is not a rental the dialog can name (no 24-hex id, no readable end). */
export function rentalOf(row: unknown): ExtendRental | null {
  const x = obj(row);
  if (!x) return null;
  const id = str(x.id);
  const end = str(x.rental_end);
  const endMs = end ? Date.parse(end) : NaN;
  if (!HEX24.test(id) || Number.isNaN(endMs)) return null;
  const v = obj(x.server);
  const facts = rentalPresentation(row);
  const shown = serverDisplay(facts);
  return {
    id,
    serverId: str(v?.id) || str(x.server_id),
    name: shown.label,
    city: shown.includesCity ? '' : facts.city?.slice(0, 200) ?? '',
    cc: str(v?.country).slice(0, 2),
    status: str(x.status),
    rentalEnd: end,
    endMs,
    free: x.is_free_tier === true,
    metal: typeof v?.is_vm === 'boolean' ? !v.is_vm : null,
    tiers: Object.hasOwn(x, 'renewal_pricing_frozen') ? tiersOf(x.renewal_pricing_frozen) : null,
    renew: renewOf(row),
  };
}

/** The rentals of one GET /rentals answer (rows the dialog cannot name are left out); null when the answer holds no list. */
export function rentalsOf(raw: unknown): ExtendRental[] | null {
  const list = obj(raw)?.data;
  if (!Array.isArray(list)) return null;
  return list.map(rentalOf).filter((r): r is ExtendRental => r !== null);
}

/** Why a rental offers no extension here, or null when it does. */
export type ExtendBlock = 'free' | 'slice' | 'ended' | 'noPrice' | 'noLength';

/** Whether this rental can be extended from the Hub: a whole bare-metal machine of the account's, active or on hold,
 *  with a fixed price for at least one length that ends after `now`. */
export function blockOf(r: ExtendRental, now: number): ExtendBlock | null {
  if (r.free) return 'free';
  if (r.metal !== true) return 'slice';
  if (r.status !== 'active' && r.status !== 'hold') return 'ended';
  if (!r.tiers || r.tiers.length === 0) return 'noPrice';
  return choicesOf(r, now).length ? null : 'noLength';
}

/** The rental's end moved on by `days` whole days (the API's own count, in UTC). */
export function extendedEnd(endMs: number, days: number): number {
  const d = new Date(endMs);
  d.setUTCDate(d.getUTCDate() + days);
  return d.getTime();
}

/** One length the dialog offers: its price and the end it buys. */
export interface ExtendChoice extends ExtendTier {
  /** The new end, ms since the epoch. */
  newEndMs: number;
}

/** The lengths offered for this rental now: every fixed price whose new end is after `now`, shortest first. */
export function choicesOf(r: ExtendRental, now: number): ExtendChoice[] {
  return (r.tiers ?? []).map((t) => ({ ...t, newEndMs: extendedEnd(r.endMs, t.days) })).filter((c) => c.newEndMs > now);
}

/** What the confirm sends: the rental, the length, the end it was shown and the price it was shown (the ceiling). */
export interface ExtendVars {
  id: string;
  days: number;
  expected: string;
  max: number;
}

export function extendBody(v: ExtendVars): { additional_days: number; expected_rental_end: string; max_charge_cents: number } {
  return { additional_days: v.days, expected_rental_end: v.expected, max_charge_cents: v.max };
}

/** A done extension, as the answer says it: the new end and what was charged (null when the answer does not say). */
export interface ExtendDone {
  rentalEnd: string;
  chargedCents: number | null;
}

/** The 2xx answer of an extension of rental `id`, or null when it is not one (another rental, no readable end). */
export function extendDoneOf(raw: unknown, id: string): ExtendDone | null {
  const d = obj(obj(raw)?.data);
  const r = obj(d?.rental);
  const end = str(r?.rental_end);
  if (!r || str(r.id).toLowerCase() !== id.toLowerCase() || !end || Number.isNaN(Date.parse(end))) return null;
  const amount = obj(d?.transaction)?.amount;
  // The transaction's amount is dollars as a JSON number; read through core's decimal rule, never a float product.
  const cents = typeof amount === 'number' && Number.isFinite(amount) && amount >= 0 ? commerceRules.buy.centsFromUsdString(amount.toFixed(2)) : null;
  return { rentalEnd: end, chargedCents: cents };
}

/** A send the dialog waits on (this visit's, or a hold core kept): the end it was sent with, its length and the price it
 *  was sent with (null when the hold does not say). */
export interface ExtendSent {
  expected: string;
  days: number;
  max: number | null;
}

/** The send a hold's identity names, or null when it does not name one this dialog can show. */
export function sentOf(identity: unknown): ExtendSent | null {
  const x = obj(identity);
  const expected = str(x?.expected);
  const days = x?.days;
  if (!expected || Number.isNaN(Date.parse(expected)) || typeof days !== 'number' || !Number.isSafeInteger(days) || days < 1 || days > EXTEND_DAYS_MAX) return null;
  return { expected, days, max: isCents(x?.max) ? x.max : null };
}

/** The length a waiting send stands for, as the dialog shows it: its price (the one it was sent with, else the rental's
 *  own for that length) and the end it buys from the end it was sent with. */
export function sentChoice(sent: ExtendSent, r: ExtendRental): ExtendChoice {
  const cents = sent.max ?? r.tiers?.find((x) => x.days === sent.days)?.cents ?? 0;
  return { days: sent.days, cents, newEndMs: extendedEnd(Date.parse(sent.expected), sent.days) };
}

/** Whether a fresh read shows the rental ending elsewhere than the end `sent` carried: the send can no longer apply, and
 *  (proved by core's read-back) it went through. A failed read or a missing row proves nothing. */
/** The rental now ends later than the end the send carried. Only a later end counts: an extension never moves it earlier. */
export const endMoved = (sent: ExtendSent, fresh: ExtendRental | null): boolean => !!fresh && fresh.endMs > Date.parse(sent.expected);

/** The hold tokens whose success a dialog has said, across mounts: the toast once per token. Every mount that sees
 *  that success still finishes (clears and closes); only the toast is said once. */
export const saidHolds = new Set<string>();

/** A held extension is settled once a fresh read shows the rental ending later than the end it carries: the API
 *  applies an extension only while the rental still ends there, so that request can no longer change anything. The
 *  same end (or an earlier one) proves nothing: a late request may still land, so the hold stays (Check again, or the
 *  warned Stop tracking). */
export function extendProves(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const id = obj(identity);
  const reads = answers[0] ?? [];
  const list = reads[reads.length - 1] as readonly ExtendRental[] | undefined;
  const want = str(id?.id);
  const sent = Date.parse(str(id?.expected));
  if (!want || Number.isNaN(sent) || !Array.isArray(list)) return undefined;
  const row = list.find((r) => r.id === want);
  return row && row.endMs > sent ? 'applied' : undefined;
}

/** The refusals the extension words, each with the action the dialog takes after it. */
export type ExtendRefusal =
  | 'short'
  | 'priceChanged'
  | 'alreadyExtended'
  | 'serverGone'
  | 'lengthGone'
  | 'noPrice'
  | 'notFound'
  | 'other';

/** The refusal's words, from the API's code (every one of them charges nothing). */
export function refusalOf(code: string | null | undefined): ExtendRefusal {
  switch (code) {
    case 'INSUFFICIENT_BALANCE':
      return 'short';
    case 'CHARGE_EXCEEDS_MAX':
    case 'CHARGE_CONFIRMATION_REQUIRED':
      return 'priceChanged';
    case 'EXTENSION_ALREADY_APPLIED':
      return 'alreadyExtended';
    case 'SERVER_UNAVAILABLE':
      return 'serverGone';
    case 'INVALID_DURATION':
      return 'lengthGone';
    case 'NO_PRICING':
      return 'noPrice';
    case 'NOT_FOUND':
    case 'RENTAL_NOT_FOUND':
      return 'notFound';
    default:
      return 'other';
  }
}

/** After a refusal the rental is read again when the refusal says it changed (another end, another price list). */
export const rereadsAfter = (r: ExtendRefusal): boolean => r === 'priceChanged' || r === 'alreadyExtended' || r === 'lengthGone' || r === 'serverGone' || r === 'notFound';

/** How much the wallet lacks for `cents`; 0 while the balance is not known (the API checks it). */
export function shortBy(cents: number, spendable: number | null): number {
  return spendable === null ? 0 : Math.max(0, cents - spendable);
}

/** The whole number of days from `now` to `ms`, never below 0. */
export const daysUntil = (ms: number, now: number): number => Math.max(0, Math.ceil((ms - now) / DAY_MS));
