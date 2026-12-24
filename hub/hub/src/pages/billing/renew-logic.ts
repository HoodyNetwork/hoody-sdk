// Dedicated rental auto-renew: the rules of the switch on a bare-metal rental (PUT /rentals/{id}/auto-renew), without
// DOM or network.
//
// What the API says, and what this file reads of it:
//   - GET /rentals and /rentals/{id} carry, on a dedicated rental, `auto_renew` (boolean), `auto_renew_term_days` (the
//     chosen term, or the term it would use when off), `auto_renew_price_cents` (the current quote in whole cents; left
//     out without billing read access), `auto_renew_needs_confirm` (the quote is above the price agreed when it was
//     turned on: turning it off and on accepts it) and `next_renewal_at` (the first wallet attempt; null when off or
//     not scheduled). The PUT answers with the same fields for that rental.
//   - An API that does not send `auto_renew` (one not updated yet) has no switch: the row keeps its manual Extend
//     rental. A row whose fields do not fit together is read the same way: the Hub never shows a switch on a guess.
//   - The renewal is paid from the wallet only (Referral credit, then the balance). A card is never charged.
import { stringOrEmpty as str } from '@core';

const HEX24 = /^[0-9a-f]{24}$/i;
/** The API's bound on a rental term (the same as one extension's, extend-logic EXTEND_DAYS_MAX). */
const TERM_DAYS_MAX = 3650;
type Raw = Record<string, unknown> | undefined;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);
const isCents = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

/** A dedicated rental's automatic renewal, as the API reports it. */
export interface MetalRenew {
  on: boolean;
  /** The term a renewal buys (days); null when the API does not say. */
  termDays: number | null;
  /** What a renewal costs now (whole cents); null when not readable or not priced. */
  priceCents: number | null;
  /** The price went above the one agreed: renewals wait until the person accepts the new price. */
  needsConfirm: boolean;
  /** The first wallet attempt exactly as the API returned it; null when off or not scheduled. */
  nextAt: string | null;
}

/** The renewal fields of one rental row (or of the switch's answer). Null when the row has no `auto_renew` boolean (an
 *  API without the feature), or when any field present has the wrong shape or the fields contradict each other (off
 *  with an attempt scheduled; a new price to accept while off or while an attempt is scheduled). */
export function renewOf(row: unknown): MetalRenew | null {
  const x = obj(row);
  if (!x || typeof x.auto_renew !== 'boolean') return null;
  const on = x.auto_renew;
  const term = x.auto_renew_term_days;
  if (term != null && !(typeof term === 'number' && Number.isSafeInteger(term) && term >= 1 && term <= TERM_DAYS_MAX)) return null;
  const price = x.auto_renew_price_cents;
  if (price != null && !isCents(price)) return null;
  const confirm = x.auto_renew_needs_confirm;
  if (confirm !== undefined && typeof confirm !== 'boolean') return null;
  const next = x.next_renewal_at;
  if (next != null && (typeof next !== 'string' || Number.isNaN(Date.parse(next)))) return null;
  const needsConfirm = confirm === true;
  if (!on && (next != null || needsConfirm)) return null;
  if (needsConfirm && next != null) return null;
  return { on, termDays: term ?? null, priceCents: price ?? null, needsConfirm, nextAt: next ?? null };
}

/** The switch's own answer: the rental it names (its whole id) and its renewal, or null when it names another rental
 *  or does not parse. */
export function renewAnswerOf(raw: unknown): { id: string; renew: MetalRenew } | null {
  const d = obj(obj(raw)?.data);
  const id = str(d?.id);
  const renew = renewOf(d);
  return HEX24.test(id) && renew ? { id, renew } : null;
}

/** GET /rentals/{id}: how many whole days the server is held after its rental ends, before its data is deleted. Null when
 *  the answer names another rental or says no such number, never a guess. */
export function holdDaysOf(raw: unknown, id: string): number | null {
  const d = obj(obj(raw)?.data);
  const days = d?.hold_days;
  return str(d?.id) === id && typeof days === 'number' && Number.isSafeInteger(days) && days >= 1 ? days : null;
}

/** What one switch send carries: the rental (its whole id) and the value. */
export interface RenewVars {
  id: string;
  auto_renew: boolean;
}

/** A held switch send is settled once a fresh read of the rentals shows that rental with the value sent. Any other read,
 *  the old value included, proves nothing: the PUT may still commit late, so the hold stays (Check again, or the warned
 *  Stop tracking). */
export function renewProves(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const id = obj(identity);
  const reads = answers[0] ?? [];
  const list = reads[reads.length - 1] as readonly { id: string; renew?: MetalRenew | null }[] | undefined;
  const want = str(id?.id);
  const sent = id?.auto_renew;
  if (!want || typeof sent !== 'boolean' || !Array.isArray(list)) return undefined;
  const row = list.find((r) => r.id === want);
  return row?.renew && row.renew.on === sent ? 'applied' : undefined;
}

/** The API's refusal of too many turn-ons in a short time (or the Hub's own request limiter). */
export const renewRateLimited = (code: string | null | undefined): boolean => code === 'RATE_LIMIT_EXCEEDED' || code === 'RATE_LIMITED';
