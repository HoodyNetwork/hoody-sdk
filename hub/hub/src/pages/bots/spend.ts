// What a Bot and everything it starts used today, and its limit a day (the agent's spend_today and day_limit_usd). Pure.
//
// Contract:
//   - `spend_today` is only in the read of one Bot by an agent that counts it. Without it the page shows no limit and sends none.
//   - A read that lacks a part it needs is no read: never a zero in its place.
//   - `unread`: the agent could not read what was used. The amounts are then not shown.

import { hubLocale } from '@kit';

export interface SpendToday {
  used: number;
  /** The part of `used` that ran over a plan: at list prices, not billed by the call. */
  plan: number;
  /** Some of it was counted by an estimate. */
  estimated: boolean;
  /** Calls whose price is not known; they are not in `used`. */
  unpriced: number;
  resetsAt: string;
  /** Set when nothing before that moment of the day could be counted. */
  countedFrom?: string;
  /** What it may use today: the limit, or more once it was let go on. Absent without a limit. */
  allowed?: number;
  reached: boolean;
  unread: boolean;
  /** What Continue allows for today in all; while `unread`, from the press on. Absent while it works. */
  continueTo?: number;
}

/** The agent's own bounds of a limit. */
export const LIMIT_MIN = 0.01;
export const LIMIT_MAX = 1_000_000;

const amount = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
const moment = (v: unknown): string | undefined => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : undefined);

export function spendTodayOf(raw: unknown): SpendToday | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const used = amount(r.used_usd);
  const plan = amount(r.plan_usd);
  const resetsAt = moment(r.resets_at);
  if (used === undefined || plan === undefined || resetsAt === undefined) return null;
  const countedFrom = moment(r.counted_from);
  const allowed = amount(r.allowed_usd);
  const continueTo = amount(r.continue_usd);
  return {
    used, plan, resetsAt, estimated: r.estimated === true, unpriced: amount(r.unpriced_calls) ?? 0, reached: r.reached === true, unread: r.unread === true,
    ...(countedFrom ? { countedFrom } : {}),
    ...(allowed !== undefined ? { allowed } : {}),
    ...(continueTo !== undefined && continueTo > 0 ? { continueTo } : {}),
  };
}

/** The Bot starts nothing new: its limit for today is reached, or what it used cannot be read. */
export const holdsForToday = (s: SpendToday | null | undefined): boolean => Boolean(s && (s.reached || s.unread));

/** Every known dollar of today ran over a plan, so nobody bills it. A call without a price may have been billed: then it is not said. */
export const planOnly = (s: SpendToday): boolean => s.plan > 0 && s.used - s.plan < 0.005 && s.unpriced === 0;

/** day_limit_usd of a Bot's read: null = no limit. */
export const dayLimitOf = (raw: unknown): number | null => (typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : null);

/** An amount in dollars, to the cent. One that is there but under a cent never reads as nothing. */
export function dollars(usd: number): string {
  const cents = new Intl.NumberFormat(hubLocale(), { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return usd > 0 && usd < 0.01 ? `< ${cents.format(0.01)}` : cents.format(usd);
}

/** A limit in few words: "$5", "$2.50". */
export const shortDollars = (usd: number): string => new Intl.NumberFormat(hubLocale(), { style: 'currency', currency: 'USD', trailingZeroDisplay: 'stripIfInteger' } as Intl.NumberFormatOptions).format(usd);

/** The limit as the form holds it: null = no limit, NaN = an amount is wanted and none is written. */
export const limitProblem = (limit: number | null): boolean => limit !== null && !(limit >= LIMIT_MIN && limit <= LIMIT_MAX);
