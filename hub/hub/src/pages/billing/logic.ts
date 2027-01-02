// The billing page's rules without DOM or network.
// Money rules, keys and the change outcome machines are hub-core's; this file
// only decides what the page shows. Sentences leave as { k, v } words, never as server prose.
import { serverDisplay, serverDisplays, serverFragment, savedServerName, subscriptionPresentation, type ServerPresentation, commerceRules, errorInfo, readLanes, type LaneReading } from '@core';
import { formatDate, formatDateTime, formatDateTimeUtc, formatMemory, formatStorage } from '@kit/format';
import { type PaidPlace, placeName } from './plans-regions';
import type { AiTier, BillingTerm, Key, PlanCode, PlanSale, PlanTerms, RawPlan, RawSub, RawUsage, ReturnState, SubTerms, Tone, TopUpMethod, Vars, Word } from './types';
import { hubDir, hubLocale } from '@kit/pure';
import type { T } from './parts/Bits.pure';

const HEX24 = /^[0-9a-f]{24}$/;

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown, max = 200): string => (typeof v === 'string' && v ? v.slice(0, max) : '');
const word = (k: Key, v?: Vars): Word => (v ? { k, v } : { k });

// ── Money and dates ─────────────────────────────────────────────────────────────────

/** Whole dollars with thousands separators ("1234" is "1,234"). */
const grouped = (whole: string): string => whole.replace(/\B(?=(\d{3})+$)/g, ',');

/** Left-to-right isolate marks (U+2066 LRI … U+2069 PDI): an amount or a date inside a right-to-left sentence stays one
 *  left-to-right run, so the bidi algorithm never moves its "$" or a bracket around it ("($290.00)", never "(290.00$)").
 *  Only while the Hub's language is written right to left; a dash (no figure) is left as it is. */
export function isolate(text: string): string {
  return hubDir() === 'rtl' && text !== '—' ? `⁦${text}⁩` : text;
}

/** An amount as the API sends it: a USD string ("12.50"). Anything else is a dash. (Core's, shared with Referrals.) In a
 *  right-to-left language the amount is isolated (isolate). */
export const usd = (s: unknown): string => isolate(commerceRules.usdText(s));

/** Integer cents. Anything else is a dash. In a right-to-left language the amount is isolated (isolate). */
export function cents(c: unknown): string {
  if (!isCount(c)) return '—';
  const f = c % 100;
  return isolate(`$${grouped(String((c - f) / 100))}.${f < 10 ? '0' : ''}${f}`);
}

/** USD string to cents; null when it is not an amount. (Core's, the same D.CC rule as usd().) */
export const centsFromUsd: (s: unknown) => number | null = commerceRules.buy.centsFromUsdString;

/** What a server purchase can spend, split as the server spends it (Referral credit first, then the wallet). */
export interface Spend {
  /** The general wallet; null when its amount could not be read. */
  generalCents: number | null;
  /** Referral credit; 0 when the answer has none or it is not an amount (it only ever under-promises, never a guess). */
  referralCents: number;
  /** general + Referral credit; null while the general wallet is unknown. */
  spendableCents: number | null;
}

/**
 * A server purchase spends Referral credit first, then the general wallet.
 * Reads the balances answer only: what is owed is never added or subtracted, and the
 * Referrals page's pending credit is never spendable.
 */
export function spendOf(b: { general: string; referral?: string | null } | null | undefined): Spend {
  const generalCents = b ? centsFromUsd(b.general) : null;
  const referralCents = (b && centsFromUsd(b.referral)) || 0;
  return { generalCents, referralCents, spendableCents: generalCents === null ? null : generalCents + referralCents };
}

export function day(iso: unknown): string | null {
  const d = typeof iso === 'string' ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? formatDate(d) : null;
}

/** A moment in UTC, for the moments the server counts in UTC (hold deadlines, the opening of orders): one style for
 *  every banner of the page, the language's medium date ("Dec 1, 2026"), with the 24-hour time when asked, then "UTC".
 *  In a right-to-left language the date is a first-strong isolate (U+2068 FSI … PDI) and "UTC" a left-to-right one: a
 *  right-to-left language's own date carries right-to-left marks between its parts (Arabic "26‏/11‏/2026"), which a
 *  left-to-right isolate would turn into strong runs and reorder ("2026/11/ 26"). */
export function utcMoment(iso: unknown, withTime = false): string | null {
  if (typeof iso !== 'string' || !iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  if (withTime) return formatDateTimeUtc(d);
  const f = new Intl.DateTimeFormat(hubLocale(), { dateStyle: 'medium', timeZone: 'UTC' });
  return hubDir() === 'rtl' ? `\u2068${f.format(d)}\u2069 ${isolate('UTC')}` : `${f.format(d)} UTC`;
}

/** A date in UTC, for the moments the server counts in UTC (hold deadlines). */
function utcDate(iso: unknown): string | null {
  return utcMoment(iso);
}

// The AI lane rules live in core (core/ai-usage.ts): Billing's usage table and the Servers cards read one rule.
export { LANES, clock, laneLevel, laneWords, type Lane, type LaneReading } from '@core';

// ── Payment return ──────────────────────────────────────────────────────────────────

export interface ReturnView {
  tone: Tone;
  word: Word;
  /** "Check again" is offered. */
  refresh: boolean;
  /** The stash goes away (received, failed, review); the others survive a reload. */
  terminal: boolean;
  busy?: boolean;
}

export function returnView(r: ReturnState | null | undefined): ReturnView {
  switch (r?.state) {
    case 'received':
      return {
        tone: 'ok',
        word: word('ret.received'),
        refresh: false,
        terminal: true,
      };
    case 'review':
      return {
        tone: 'warn',
        word: word(r.credited ? 'ret.reviewCredited' : 'ret.review'),
        refresh: false,
        terminal: true,
      };
    case 'failed':
      return {
        tone: 'danger',
        word: word('ret.failed'),
        refresh: false,
        terminal: true,
      };
    case 'cancelled':
      return {
        tone: 'info',
        word: word('ret.cancelled'),
        refresh: true,
        terminal: false,
      };
    case 'processing':
      return {
        tone: 'info',
        word: word('ret.processing'),
        refresh: true,
        terminal: false,
      };
    case 'unverified':
      return {
        tone: 'warn',
        word: word('ret.unverified'),
        refresh: true,
        terminal: false,
      };
    default:
      return {
        tone: 'info',
        word: word('ret.checking'),
        refresh: false,
        terminal: false,
        busy: true,
      };
  }
}

// ── Subscriptions ───────────────────────────────────────────────────────────────────

const ORDER: Record<string, number> = {
  held: 0,
  past_due: 1,
  provisioning: 2,
  delivery_failed: 3,
  change_stuck: 4,
  active: 5,
  wiping: 6,
  terminated: 8,
  host_wiped: 8,
};
/** What needs attention first; one whose computers stop soon (commerceRules.stopAhead) stands with past due. */
const rank = (s: RawSub): number => ORDER[commerceRules.stopAhead(s) ? 'past_due' : s.state] ?? 7;
const TOGGLE = new Set(['provisioning', 'active']);
const BUSY = new Set(['provisioning', 'wiping']);

export type PayKind = 'pay' | 'retry' | null;

/** Tone and "Pay now" kind of a subscription state (no words). */
export function cardView(sub: Pick<RawSub, 'state' | 'delete_at' | 'hold_stop_at' | 'active_operation_id'>): { tone: Tone | 'busy' | 'muted'; pay: PayKind } {
  const op = !!sub.active_operation_id;
  switch (sub.state) {
    case 'provisioning':
      return { tone: 'busy', pay: null };
    case 'active':
      return { tone: commerceRules.stopAhead(sub) ? 'warn' : 'ok', pay: null };
    case 'past_due':
      return op ? { tone: 'busy', pay: null } : { tone: 'warn', pay: 'pay' };
    case 'held':
      if (sub.delete_at === null) return op ? { tone: 'busy', pay: null } : { tone: 'warn', pay: 'retry' };
      return { tone: 'danger', pay: 'pay' };
    case 'wiping':
      return { tone: 'danger', pay: null };
    case 'terminated':
    case 'host_wiped':
      return { tone: 'muted', pay: null };
    case 'delivery_failed':
    case 'change_stuck':
      return { tone: 'warn', pay: null };
    default:
      return { tone: 'muted', pay: null };
  }
}

const ST: Record<string, Key> = {
  provisioning: 'subs.stProvisioning',
  active: 'subs.stActive',
  wiping: 'subs.stWiping',
  terminated: 'subs.stEnded',
  host_wiped: 'subs.stEnded',
  delivery_failed: 'subs.stFailed',
  change_stuck: 'subs.stStuck',
};

/** The state in words. `short` is the one-word chip text; `long` the full sentence. */
export function stateWords(sub: Pick<RawSub, 'state' | 'delete_at' | 'hold_stop_at' | 'active_operation_id' | 'auto_renew'>): Word {
  const op = !!sub.active_operation_id;
  if (commerceRules.stopAhead(sub)) return word('subs.stPastDue');
  switch (sub.state) {
    case 'past_due':
      return word(!op ? 'subs.stPastDue' : sub.auto_renew === false ? 'subs.stStoppingOff' : 'subs.stStopping');
    case 'held': {
      if (sub.delete_at === null) return word(op ? 'subs.stResuming' : 'subs.stResumeFailed');
      const when = utcDate(sub.delete_at);
      return when ? word('subs.stHeld', { date: when }) : word('subs.stHeldNoDate');
    }
    default:
      return word(ST[sub.state] ?? 'subs.stOther');
  }
}

/** One word for the state chip; the long sentence goes in the row's second line or tooltip. */
export function stateChip(sub: Pick<RawSub, 'state' | 'delete_at' | 'hold_stop_at' | 'active_operation_id'>): Word {
  const op = !!sub.active_operation_id;
  switch (sub.state) {
    case 'provisioning':
      return word('subs.chipSettingUp');
    case 'active':
      return word(commerceRules.stopAhead(sub) ? 'subs.chipUnpaid' : 'subs.chipActive');
    case 'past_due':
      return word(op ? 'subs.chipStopping' : 'subs.chipUnpaid');
    case 'held':
      return word(sub.delete_at === null ? (op ? 'subs.chipResuming' : 'subs.chipResumeFailed') : 'subs.chipOnHold');
    case 'wiping':
      return word('subs.chipDeleting');
    case 'terminated':
    case 'host_wiped':
      return word('subs.chipEnded');
    case 'delivery_failed':
      return word('subs.chipSetupFailed');
    case 'change_stuck':
      return word('subs.chipFinishing');
    default:
      return word('subs.chipUnavailable');
  }
}

export interface PlanInfo {
  title: string;
  priceCents: number | null;
  holdDays: number | null;
}

export function planTitle(p: (Pick<RawPlan, 'text'> & { type?: string }) | null | undefined): string {
  const t = p?.text ?? {};
  return str(t.title, 120) || str(t.type_label, 120) || str(p?.type, 120);
}

export function planIndex(plans: readonly RawPlan[] | null | undefined): Record<string, PlanInfo> {
  const idx: Record<string, PlanInfo> = Object.create(null) as Record<string, PlanInfo>;
  for (const p of plans ?? []) {
    if (!p || typeof p.id !== 'string' || !p.id) continue;
    idx[p.id] = {
      title: planTitle(p),
      priceCents: isCount(p.price_cents_per_month) ? p.price_cents_per_month : null,
      holdDays: isCount(p.hold_days) ? p.hold_days : null,
    };
  }
  return idx;
}

/** The subscription's own plan terms first, the catalogue by that exact version second. `fromCatalogue`: a term the
 *  person is shown (title, price or hold period) came from the catalogue, so it is only as fresh as the plans read. */
export function infoFor(sub: RawSub, idx: Record<string, PlanInfo>): PlanInfo & { fromCatalogue: boolean } {
  const own: PlanTerms | null = sub.plan && typeof sub.plan === 'object' ? sub.plan : null;
  const cat = sub.plan_id !== undefined && Object.prototype.hasOwnProperty.call(idx, sub.plan_id) ? idx[sub.plan_id] : undefined;
  const ownTitle = own && typeof own.title === 'string' && own.title ? own.title : '';
  const ownPrice = own && isCount(own.price_cents_per_month) ? own.price_cents_per_month : null;
  const ownHold = own && isCount(own.hold_days) ? own.hold_days : null;
  return {
    title: ownTitle || cat?.title || '',
    priceCents: ownPrice ?? (cat?.priceCents ?? null),
    holdDays: ownHold ?? (cat?.holdDays ?? null),
    fromCatalogue: !!cat && ((!ownTitle && !!cat.title) || (ownPrice === null && cat.priceCents !== null) || (ownHold === null && cat.holdDays !== null)),
  };
}

export function isUnnamedHost(sub: Pick<RawSub, 'server_display_name' | 'server_name'> | string): boolean {
  return !savedServerName(typeof sub === 'string' ? sub : sub.server_display_name);
}

export function hostLabel(sub: Partial<RawSub>): string {
  return serverFragment(sub.serverLabel) || serverDisplay(subscriptionPresentation(sub)).label;
}

/** Billing's reading of core's upgrade gate (active, no change running, inside a paid period): ok, busy, or not offered (period ended or another state). */
export function upgradeState(sub: RawSub | null | undefined, now: number = Date.now()): 'ok' | 'busy' | null {
  const g = commerceRules.upgradeGate(sub, now);
  return g === 'ok' || g === 'busy' ? g : null;
}

export interface SubRow {
  id: string;
  serverId: string | null;
  title: string;
  host: string;
  /** True when the server has no user-chosen name yet (generated `paid-<hex>` or missing). */
  unnamed: boolean;
  /** Raw ISO delete deadline when the server is on hold with a scheduled deletion, else null. */
  deleteAt: string | null;
  /** Raw ISO paid-through timestamp when known, else null. */
  paidThrough: string | null;
  country: string | null;
  /** Where the server is ("Frankfurt, Germany"), from the subscription's own region; null when it names none. */
  place: string | null;
  tone: Tone | 'busy' | 'muted';
  chip: Word;
  words: Word;
  /** Paid until / Renews / Runs until / Unpaid since, with the date (and, on a row whose term is read, the term and the
   *  renewal's charge). The one sentence both the Wallet table's Dates and the Home widget show. `v.date` is the date. */
  dates: Word | null;
  priceCents: number | null;
  /** What the next renewal charges with its period ("$120.00/yr"); the plan's monthly price on a row nothing renews;
   *  null when it is not known (a live row whose renewal could not be read). */
  price: Word | null;
  /** One short tag under the price: a term switch is scheduled, or the term is no longer sold and it renews monthly. */
  priceTag: 'switching' | 'monthlyNext' | null;
  /** The row's billing term in months (null: not read). */
  termMonths: number | null;
  /** The term chosen for the next renewal; null when it keeps the current one. */
  nextTermMonths: number | null;
  /** The terms a switch may choose (monthly and the plan's terms on sale, shortest first): only an active row with its
   *  term read; one term or none means there is nothing to switch. */
  switchable: number[];
  holdDays: number | null;
  /** A shown term (title, price, hold period) came from the plan catalogue, not the subscription's own plan. */
  termsFromCatalogue: boolean;
  /** The auto-renew switch applies (the renewal worker selects only provisioning and active). */
  renewable: boolean;
  renewOn: boolean;
  /** Its renewal was not paid and its computers still run, for a day at most: `dates.v.date` is the time they stop. */
  stopSoon: boolean;
  /** A row the page re-reads while it is shown. */
  busy: boolean;
  pay: PayKind;
  upgrade: 'ok' | 'busy' | null;
}

type HostOf = Pick<SubRow, 'id' | 'host' | 'title' | 'unnamed'>;

/** All lists, banners and payment prompts share the same presentation, including collision suffixes. */
export function displayHost(r: HostOf, _t: T, among?: readonly HostOf[]): string {
  const row = among?.find((o) => o.id === r.id) ?? r;
  return serverFragment(row.host) || serverDisplay({ plan: r.title, kind: 'paid' }).label;
}

/** Where a subscription's server is, as the API sent it; null when it names no region. */
export const subPlace = (sub: Pick<RawSub, 'region'> | null | undefined): PaidPlace | null => commerceRules.paidPlace(sub?.region);
/** The same as words ("Frankfurt, Germany"), or null. */
export const subPlaceName = (sub: Pick<RawSub, 'region'> | null | undefined): string | null => {
  const p = subPlace(sub);
  return p ? placeName(p) : null;
};

export function subRow(sub: RawSub, idx: Record<string, PlanInfo>, now: number = Date.now()): SubRow {
  const info = infoFor(sub, idx);
  const shown = serverDisplay({ ...subscriptionPresentation(sub), plan: info.title });
  const view = cardView(sub);
  const pd = day(sub.paid_through);
  const terms = subTermsOf(sub);
  let dates: Word | null = null;
  if (pd && TOGGLE.has(sub.state)) dates = renewDates(sub, terms, pd);
  else if (pd && (sub.state === 'held' || sub.state === 'past_due'))
    dates = word(sub.state === 'held' && sub.delete_at === null ? 'subs.paidUntil' : 'subs.unpaidSince', { date: pd });
  const up = upgradeState(sub, now);
  return {
    id: sub.id,
    serverId: sub.server_id ?? null,
    title: serverFragment(info.title),
    host: shown.label,
    unnamed: !shown.named,
    deleteAt: typeof sub.delete_at === 'string' && !Number.isNaN(Date.parse(sub.delete_at)) ? sub.delete_at : null,
    paidThrough: typeof sub.paid_through === 'string' && !Number.isNaN(Date.parse(sub.paid_through)) ? sub.paid_through : null,
    // The flag is the region's own country when the subscription names its region.
    country: (subPlace(sub)?.country || sub.country) ?? null,
    place: shown.includesCity ? null : subPlaceName(sub),
    tone: view.tone,
    chip: stateChip(sub),
    words: stateWords(sub),
    dates,
    priceCents: info.priceCents,
    price: rowPrice(sub, terms, info.priceCents),
    // Tagged only while the row will renew (auto-renew on): a row that stops at the end of its period renews nothing.
    priceTag:
      TOGGLE.has(sub.state) && sub.auto_renew !== false && terms?.renewal ? (terms.renewal.fallsBackToMonthly ? 'monthlyNext' : terms.nextTermMonths !== null ? 'switching' : null) : null,
    termMonths: terms?.termMonths ?? null,
    nextTermMonths: terms?.nextTermMonths ?? null,
    switchable: sub.state === 'active' && terms ? switchableTerms(terms) : [],
    holdDays: info.holdDays,
    termsFromCatalogue: info.fromCatalogue,
    renewable: TOGGLE.has(sub.state) && typeof sub.auto_renew === 'boolean',
    renewOn: sub.auto_renew === true,
    stopSoon: !!commerceRules.stopAhead(sub),
    busy: BUSY.has(sub.state) || !!sub.active_operation_id,
    pay: view.pay,
    upgrade: up,
  };
}

// ── Billing terms ───────────────────────────────────────────────────────────────────
// Every figure below is the API's own (a plan's billing_terms, a subscription's renewal, a quote): the Hub picks and
// words them, never computes a price, a per-month figure or a saving. Sentences are whole count-based keys.

/** A subscription's parsed term fields (data.ts withSubTerms), or null when they were not read. */
function subTermsOf(sub: RawSub): SubTerms | null {
  const t = sub.terms;
  return t && typeof t === 'object' && commerceRules.termMonths(t.termMonths) ? t : null;
}

/** A term length as a standalone name (a radio's label, a table cell, a fact value): never slotted into a sentence. */
const TERM_NAMES: Readonly<Record<number, Key>> = { 1: 'term.monthly', 3: 'term.quarterly', 6: 'term.semiAnnual', 12: 'term.yearly', 24: 'term.twoYear' };
export function termName(months: number): Word {
  const k = TERM_NAMES[months];
  return k ? word(k) : word('term.months', { count: months });
}

/** The standard term lengths a sentence may have a whole key of its own for (one name per term everywhere: "yearly",
 *  never "every 12 months" beside "Yearly"). A key per sentence and term, never a term name slotted into a sentence. */
export type NamedTermKeys = Readonly<Partial<Record<1 | 3 | 6 | 12 | 24, Key>>>;

/** A term sentence: the sentence's own whole key for a standard term when it has one (`named`), else its count key
 *  (`base`, with its _one / _other forms). `count` is always set to the months. */
export function termSentence(base: Key, months: number, named: NamedTermKeys, v: Vars = {}): Word {
  const own = (named as Readonly<Record<number, Key | undefined>>)[months];
  return word(own ?? base, { count: months, ...v });
}

/** A term's offer as standalone words ("2 months free", "15% off", both); null when it has none. */
export function termOffer(term: Pick<BillingTerm, 'freeMonths' | 'discountPercent'> | null | undefined): Word | null {
  if (!term) return null;
  const free = term.freeMonths;
  const off = term.discountPercent;
  if (free > 0 && off > 0) return word('term.freeAndOff', { count: free, pct: off });
  if (free > 0) return word('term.free', { count: free });
  if (off > 0) return word('term.off', { pct: off });
  return null;
}

/** A charge with its period, short: "$12.00/mo", "$120.00 / yr", "$32.00 / 3 mo". */
export function termShortPrice(chargeCents: number, months: number): Word {
  if (months === 1) return word('buy.perMonthShort', { price: cents(chargeCents) });
  if (months === 12) return word('term.short.year', { price: cents(chargeCents) });
  return word('term.short.months', { price: cents(chargeCents), count: months });
}

/** The parsed terms of a plan (the plans read's), never anything else. */
export function planTermsOf(p: { terms?: unknown } | null | undefined): BillingTerm[] {
  return p && Array.isArray(p.terms) ? (p.terms as BillingTerm[]) : [];
}

/** A code makes this plan's reduced price, or may make it as far as this session is told. */
export const mayBeCode = (p: RawPlan): boolean => !!p.sale && (!!p.sale.code || !!p.saleUnclear);

/** The plan at its price without this account's code. An upgrade never uses a code: its cards show this one, and its checkout
 *  the quote's own figures. The account's permanent discount is a sale without a code: the API gives it on an upgrade too. */
export function atListPrice(p: RawPlan): RawPlan {
  return p.sale && mayBeCode(p) ? { ...p, price_cents_per_month: p.sale.listCentsPerMonth, terms: p.sale.listTerms, sale: null } : p;
}

/** The plan a checkout is about, as the list is read again under it. `last`: the entry it showed; `found`: the one its
 *  link names now. Once its request went out (`sent`) it stays with the plan that was bought: the purchase uses the code
 *  up, so the next list already has another version in its place. Before that, a version that left the list because of a
 *  code (used or over elsewhere, or new) gives way to the one version of the same plan; the price is read again and
 *  agreed to again. Any other plan that left the list is gone. */
export function planNow(last: RawPlan | null, found: RawPlan | null, list: readonly RawPlan[] | null | undefined, sent: boolean): RawPlan | null {
  if (!last) return found;
  if (sent && (last.sale || found?.sale)) return last;
  if (found) return found;
  const same = (list ?? []).filter((p) => validPlan(p) && p.family_id === last.family_id);
  const next = same.length === 1 ? same[0]! : null;
  // `last` itself still listed: the version that took the place of the link's own a moment ago.
  return next && (next.id === last.id || last.sale || next.sale) ? next : null;
}

/** What a purchase with a code pays instead of the normal price, on one billing term, and the monthly price that stays with
 *  the plan: the list's own figures. A term's amount is never promised for longer than that term. */
export function saleSaid(p: RawPlan | null, months: number | null): { code: string; price: string; list: string; months: number; month: string; monthList: string } | null {
  if (!p?.sale?.code) return null;
  const { code, listTerms, listCentsPerMonth } = p.sale;
  const monthly = { month: cents(p.price_cents_per_month), monthList: cents(listCentsPerMonth) };
  if (months === null || months === 1) return { code, price: monthly.month, list: monthly.monthList, months: 1, ...monthly };
  const now = p.terms?.find((x) => x.termMonths === months);
  const was = listTerms.find((x) => x.termMonths === months);
  return now && was ? { code, price: cents(now.chargeCents), list: cents(was.chargeCents), months, ...monthly } : null;
}

/** A code as typed, compared with the account's: letters and digits only, any case, with or without the dashes. */
export function codeTyped(codes: readonly PlanCode[], typed: string): PlanCode | null {
  const bare = (x: string) => x.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const want = bare(typed);
  return want ? (codes.find((c) => bare(c.code) === want) ?? null) : null;
}

/** Every term length on sale across the given plans, shortest first. One length or none: no term choice to offer. */
export function termUnion(cards: readonly { terms: readonly BillingTerm[] }[]): number[] {
  return [...new Set(cards.flatMap((c) => c.terms.map((x) => x.termMonths)))].sort((a, b) => a - b);
}

/** The term the Plans view shows: the one the address asks for while some plan sells it, else the shortest on sale. */
export function pickTerm(union: readonly number[], asked: unknown): number | null {
  const n = typeof asked === 'string' && /^\d{1,2}$/.test(asked) ? Number(asked) : typeof asked === 'number' ? asked : NaN;
  return union.includes(n) ? n : (union[0] ?? null);
}

/** What one plan card shows for the active term: that term when the plan sells it, else the plan's own shortest term
 *  (`fallback`: its checkout opens on that term). `only`: the plan sells that one term alone, and the card says so ("Monthly
 *  only"); a plan that sells other terms but not the active one says how the term shown is billed instead, since "only"
 *  would be untrue. null: the plan lists none. */
export interface CardTerm {
  term: BillingTerm;
  fallback: boolean;
  only: boolean;
}
export function cardTerm(card: { terms: readonly BillingTerm[] }, active: number | null): CardTerm | null {
  const own = active === null ? undefined : card.terms.find((x) => x.termMonths === active);
  if (own) return { term: own, fallback: false, only: false };
  const first = card.terms[0];
  return first ? { term: first, fallback: active !== null, only: active !== null && card.terms.length === 1 } : null;
}

/** The card's lines under its price: the offer and the saving when the term saves something, then how it is billed. */
export function cardTermLines(ct: CardTerm, active: number | null = null): { offer: Word | null; save: Word | null; note: Word } {
  const t = ct.term;
  const saves = t.savingsCents > 0;
  return {
    offer: saves ? termOffer(t) : null,
    save: saves ? word('term.save', { amount: cents(t.savingsCents) }) : null,
    note: cardTermNote(ct, active),
  };
}

/** A billing term choice's badge on Plans (the offer under its name), from the plans' own billing_terms only: none on the
 *  shortest term or when no plan saves on it; the exact offer when every plan on sale sells the term with the same offer
 *  ("2 months free"); "Up to N months free" / "Up to N% off" when some plans or different amounts of one kind save; none
 *  when the plans mix kinds (months free on one, a percentage on another: each card's ribbon says its own). Never computed
 *  from prices. */
export function termBadge(cards: readonly { terms: readonly BillingTerm[] }[], months: number): Word | null {
  const union = termUnion(cards);
  if (union.length < 2 || months === union[0]) return null;
  const sold = cards.map((c) => c.terms.find((x) => x.termMonths === months)).filter((x): x is BillingTerm => !!x);
  const savers = sold.filter((x) => x.freeMonths > 0 || x.discountPercent > 0);
  const first = savers[0];
  if (!first) return null;
  if (savers.length === cards.length && savers.every((x) => x.freeMonths === first.freeMonths && x.discountPercent === first.discountPercent)) return termOffer(first);
  if (savers.every((x) => x.freeMonths > 0 && x.discountPercent === 0)) return word('term.badgeUpToMonths', { count: Math.max(...savers.map((x) => x.freeMonths)) });
  if (savers.every((x) => x.discountPercent > 0 && x.freeMonths === 0)) return word('term.badgeUpToPct', { pct: Math.max(...savers.map((x) => x.discountPercent)) });
  return null;
}

/** A plan card's billed line for the term it shows (cardTerm): how the shown term is billed, in the term's own name
 *  ("$120.00 billed yearly"; "Paid monthly from your wallet"); a plan that sells only that term says so ("Monthly
 *  only"); a plan that sells other terms but not the one picked, billed monthly, says it lacks the picked term ("No
 *  quarterly billing — paid monthly"). */
const BILLED_NAMED: NamedTermKeys = { 3: 'term.billedQuarterly', 12: 'term.billedYearly' };
const NO_TERM_NAMED: NamedTermKeys = { 3: 'term.noTermQuarterly', 12: 'term.noTermYearly' };
const ONLY_NAMED: NamedTermKeys = { 3: 'term.onlyQuarterly', 12: 'term.onlyYearly' };
export function cardTermNote(ct: CardTerm, active: number | null): Word {
  const t = ct.term;
  if (ct.only) return termSentence('term.only', t.termMonths, ONLY_NAMED);
  if (ct.fallback && active !== null && t.termMonths === 1) return termSentence('term.noTerm', active, NO_TERM_NAMED);
  return termSentence('term.billed', t.termMonths, BILLED_NAMED, { total: cents(t.chargeCents) });
}

/** The billing term an upgrade keeps for the period the server has paid: its months when they read as a term, else
 *  null (the page then says it keeps its term plainly). The page says it in the term's own name, one whole key per
 *  standard term ("Keeps yearly billing for this period."). */
export function upgradeTermOf(sub: Pick<RawSub, 'terms'> | null | undefined): number | null {
  const m = sub?.terms?.termMonths;
  return typeof m === 'number' && commerceRules.termMonths(m) ? m : null;
}

/** The terms a running subscription may switch to: monthly (always accepted, even when not sold to new buyers) and its
 *  plan's terms on sale, shortest first. */
export function switchableTerms(terms: Pick<SubTerms, 'planTerms'>): number[] {
  return [...new Set([1, ...terms.planTerms.map((x) => x.termMonths)])].sort((a, b) => a - b);
}

/** A running row's dates sentence: renews (with the term and the renewal's charge), stops, a scheduled switch, or a
 *  term no longer sold renewing monthly. Without a readable term or renewal, the old words (no charge named). */
function renewDates(sub: RawSub, terms: SubTerms | null, date: string): Word {
  // Not renewed: its computers run one more day. The exact time they stop, and what to do before it.
  const stop = commerceRules.stopAhead(sub);
  if (stop) return word(stop.deletes ? 'subs.stopSoonDelete' : sub.auto_renew === false ? 'subs.stopSoonOff' : 'subs.stopSoon', { date: utcMoment(stop.at, true) ?? date });
  if (!terms) return word(sub.auto_renew === false ? 'subs.stops' : 'subs.renews', { date });
  if (sub.auto_renew === false) return termSentence('subs.stopsTerm', terms.termMonths, STOPS_TERM, { date });
  const r = terms.renewal;
  if (!r) return word('subs.renews', { date });
  const charge = cents(r.chargeCents);
  if (r.fallsBackToMonthly) return termSentence('subs.fallbackMonthly', terms.nextTermMonths ?? terms.termMonths, FALLBACK_MONTHLY, { charge, date });
  if (terms.nextTermMonths !== null) return termSentence('subs.switchTerm', r.termMonths, SWITCH_TERM, { charge, date });
  return termSentence('subs.renewsTerm', r.termMonths, RENEWS_TERM, { charge, date });
}

/** The API charges a renewal from 15 minutes before the paid period ends; one more, as the page's time moves once a minute. */
const CHARGED_AHEAD_MS = 16 * 60_000;

/** What turning auto-renew on does for a server whose switch is off: `due`: its renewal is charged at once (its paid time is
 *  over or about to be). `dates`: its sentence with auto-renew on; for one that waits, when its computers stop and that the
 *  renewal is charged within a minute. `longer`: it renews for more than a month, so a wallet that only covers one month
 *  pays that month instead (`monthCents`, the plan's monthly price; null when it is not known or the term is a month). */
export function turnOnTerms(sub: RawSub, now: number): { due: boolean; dates: Word | null; longer: boolean; monthCents: number | null } {
  const date = day(sub.paid_through);
  const longer = (subTermsOf(sub)?.renewal?.termMonths ?? 1) > 1, month = sub.plan?.price_cents_per_month;
  const waits = !!commerceRules.stopAhead(sub);
  return {
    due: waits || (typeof sub.paid_through === 'string' && Date.parse(sub.paid_through) - CHARGED_AHEAD_MS <= now),
    dates: date ? renewDates({ ...sub, auto_renew: !waits }, subTermsOf(sub), date) : null,
    longer,
    monthCents: longer && isCount(month) ? month : null,
  };
}

// The Wallet dates sentences' own keys for the named terms (one name per term: "yearly", never "every 12 months").
const RENEWS_TERM: NamedTermKeys = { 3: 'subs.renewsTermQuarterly', 12: 'subs.renewsTermYearly' };
const STOPS_TERM: NamedTermKeys = { 3: 'subs.stopsTermQuarterly', 12: 'subs.stopsTermYearly' };
const SWITCH_TERM: NamedTermKeys = { 3: 'subs.switchTermQuarterly', 12: 'subs.switchTermYearly' };
const FALLBACK_MONTHLY: NamedTermKeys = { 3: 'subs.fallbackMonthlyQuarterly', 12: 'subs.fallbackMonthlyYearly' };

/** States that renew nothing (the API sends no renewal for them): the price column shows the plan's monthly price. */
const NO_RENEWAL = new Set(['terminated', 'host_wiped', 'wiping', 'delivery_failed']);

/** The Price column: the next renewal's charge and period; on a row nothing renews, the plan's monthly price; on a live
 *  row whose renewal is not known, nothing (a dash), never the monthly price as a guess. A row that owes a payment
 *  (commerceRules.owesPayment) shows the plan's monthly price: Pay now bills one month at list and renews monthly, so its
 *  answer's renewal is never charged. A paid hold (a free recovery) keeps its term's renewal. */
function rowPrice(sub: RawSub, terms: SubTerms | null, monthlyCents: number | null): Word | null {
  if (commerceRules.owesPayment(sub)) return monthlyCents !== null ? word('buy.perMonthShort', { price: cents(monthlyCents) }) : null;
  if (terms?.renewal) return termShortPrice(terms.renewal.chargeCents, terms.renewal.termMonths);
  // A row with no term fields at all (an answer of an API from before billing terms: every row monthly) keeps the plan's
  // monthly price. A row the subscriptions read parsed always has `terms` (null when unreadable).
  const legacy = sub.terms === undefined;
  if ((legacy || NO_RENEWAL.has(sub.state)) && monthlyCents !== null) return word('buy.perMonthShort', { price: cents(monthlyCents) });
  return null;
}

/** Rows ordered by what needs attention first (held, unpaid, setting up ... ended). */
export function subRows(subs: readonly RawSub[], plans: readonly RawPlan[] | null | undefined, now: number = Date.now()): SubRow[] {
  const idx = planIndex(plans);
  const sorted = subs
    .filter((s) => s && typeof s.id === 'string' && s.id && typeof s.state === 'string')
    .slice()
    .sort((a, b) => rank(a) - rank(b));
  const rows = sorted.map((s) => subRow(s, idx, now));
  const names = serverDisplays(sorted.map((s, i) => ({ ...subscriptionPresentation(s), plan: rows[i]!.title })));
  return rows.map((r, i) => ({ ...r, host: names[i]!.label }));
}

/** Why the header calls the balance low: servers on hold that are unpaid; a renewal that is due and not paid, its
 *  computers about to be stopped (commerceRules.stopAhead); or the first auto-renewal of the coming week that the wallet
 *  no longer covers (its charge and its date, the API's own). */
export type LowBalance = { kind: 'held'; count: number } | { kind: 'due'; cents: number } | { kind: 'renewal'; cents: number; date: string };

/** How far ahead a renewal counts for the low rule. */
export const LOW_AHEAD_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The low rule of the header balance (the API has no such flag). Low when a paid server is on hold unpaid, or when
 * the wallet with Referral credit (`spendableCents`) does not cover the auto-renewals due within a week, or due already
 * while the computers still run for a day, taken in the order they fall due: the first one it cannot pay is named. Nothing read, nothing said: a subscription whose renewal
 * charge or date is not read counts for nothing, and a wallet that pays for nothing is never low, even at zero.
 */
export function lowBalance(subs: readonly RawSub[] | null | undefined, spendableCents: number | null, now: number = Date.now()): LowBalance | null {
  const list = subs ?? [];
  const held = list.filter((s) => s?.state === 'held' && cardView(s).pay === 'pay').length;
  if (held > 0) return { kind: 'held', count: held };
  if (spendableCents === null) return null;
  const due = list
    .flatMap((s) => {
      const charge = s && TOGGLE.has(s.state) && s.auto_renew === true ? subTermsOf(s)?.renewal?.chargeCents : undefined;
      const at = typeof s?.paid_through === 'string' ? new Date(s.paid_through).getTime() : NaN;
      const overdue = !!s && !!commerceRules.stopAhead(s);
      return isCount(charge) && charge > 0 && !Number.isNaN(at) && (overdue || (at > now && at - now <= LOW_AHEAD_MS)) ? [{ cents: charge, at, overdue, date: s.paid_through as string }] : [];
    })
    .sort((a, b) => a.at - b.at);
  let left = spendableCents;
  for (const d of due) {
    if (d.cents > left) return d.overdue ? { kind: 'due', cents: d.cents } : { kind: 'renewal', cents: d.cents, date: d.date };
    left -= d.cents;
  }
  return null;
}

/** The servers on hold that have something to press: Pay now, or Start it again. A held server with a change running has nothing to press yet. */
export function heldRows(subs: readonly RawSub[], plans: readonly RawPlan[] | null | undefined, now: number = Date.now()): SubRow[] {
  return subRows(subs.filter((s) => s?.state === 'held'), plans, now).filter((r) => r.pay);
}

/** A handle this long is a whole id: it names the subscription with that id or none, never one whose id ends with it (a
 *  whole-id link never opens another subscription). Subscription ids are 24 characters. */
const WHOLE_ID_MIN = 24;

/** The subscription a pay or upgrade link names: only by its whole id (every link the hub makes carries it).
 *  A shorter handle names none here: an ending may name another subscription once the list changes. */
export function subByWholeId(subs: readonly RawSub[] | null | undefined, id: string | null | undefined): RawSub | null {
  return id && id.length >= WHOLE_ID_MIN ? ((subs ?? []).find((s) => s.id === id) ?? null) : null;
}

/** A link handle shorter than a whole id: an old short link, which no checkout opens by (it reads "can't tell"). */
export function subHandleShort(id: string | null | undefined): boolean {
  return !!id && id.length < WHOLE_ID_MIN;
}

/** The short handle of a subscription for URLs: the last 8 characters (never the whole id). Pay and upgrade links carry
 *  the whole id instead: a shared ending names neither, and an ending can name another
 *  subscription once the list changes. */
export function subHandle(id: string): string {
  return id.slice(-8);
}

/** True when a handle's ending belongs to more than one subscription, so it names none of them. */
export function subHandleShared(subs: readonly RawSub[] | null | undefined, handle: string | null | undefined): boolean {
  return subsNamed(subs, handle).length > 1;
}

function subsNamed(subs: readonly RawSub[] | null | undefined, handle: string | null | undefined): readonly RawSub[] {
  if (!handle) return [];
  const list = subs ?? [];
  const exact = list.find((s) => s.id === handle);
  if (exact) return [exact];
  return handle.length >= 6 && handle.length < WHOLE_ID_MIN ? list.filter((s) => s.id.endsWith(handle)) : [];
}

/** The list is read again while a row is changing (setting up, stopping, resuming, upgrading). */
export function anyBusy(rows: readonly SubRow[]): boolean {
  return rows.some((r) => r.busy || r.upgrade === 'busy');
}

// ── Plans ───────────────────────────────────────────────────────────────────────────

export function tierOf(p: { ai_tier?: string } | null | undefined): AiTier | null {
  const t = p?.ai_tier;
  return t === 'free' || t === 'plus' || t === 'pro' || t === 'bare_metal' ? t : null;
}

function multOf(p: { resources?: { ai_multiplier?: number } } | null | undefined): number | null {
  const m = p?.resources?.ai_multiplier;
  return isCount(m) && m >= 1 ? m : null;
}

export interface SpecRow {
  id: commerceRules.PlanFactId;
  label: Key;
  /** A number with its unit, or a word when the value needs words (disk read and write that differ). */
  value: string | Word;
  /** Memory and disk only: the catalogue's own size in GB behind `value`, for a reader that needs the number (the Plans
   *  "Next" hint leaves a memory of 0 out), never the formatted text. */
  gb?: number;
}

const FACT_LABEL: Record<commerceRules.PlanFactId, Key> = {
  cores: 'buy.resCpu',
  ram: 'buy.resRam',
  disk: 'buy.resDisk',
  computers: 'buy.resComputers',
  io: 'buy.resDiskIo',
  net: 'buy.resNetwork',
  snapshots: 'buy.resSnapshots',
  aliases: 'buy.resAliases',
  boturls: 'buy.resBotUrls',
  ai: 'buy.includedAi',
};

/**
 * The comparison rows one plan has: core's planFacts (the Market reads the same list), with Billing's labels, in the
 * plan cards' order: Computers first, then the rest in core's order (the checkout's "What you get" reads as the card
 * the person pressed). A field the API left out is left out.
 */
export function planRows(p: RawPlan): SpecRow[] {
  const facts = commerceRules.planFacts(p);
  return [...facts.filter((f) => f.id === 'computers'), ...facts.filter((f) => f.id !== 'computers')].map((f): SpecRow => {
    const label = FACT_LABEL[f.id];
    switch (f.id) {
      // Sizes by the kit's formatters, the words the Market uses for the same catalogue: 1,024 GB of memory reads
      // 1 TB, 1,000 GB of disk reads 1 TB.
      case 'ram':
        return { id: f.id, label, value: formatMemory(f.value), gb: f.value };
      case 'disk':
        return { id: f.id, label, value: formatStorage(f.value), gb: f.value };
      case 'io':
        return { id: f.id, label, value: f.write === undefined ? isolate(`${f.value} MiB/s`) : word('buy.resDiskIoSplit', { r: f.value, w: f.write }) };
      case 'net':
        return { id: f.id, label, value: isolate(`${f.value} Mbit/s`) };
      // The multiple in the cards' own words ("4×"), translated, never a hard-coded sign.
      case 'ai':
        return { id: f.id, label, value: word('plans.aiMultStandard', { n: f.value }) };
      default:
        return { id: f.id, label, value: String(f.value) };
    }
  });
}

export interface PlanCard {
  id: string;
  family: string;
  title: string;
  label: string;
  tier: AiTier | null;
  mult: number | null;
  priceCents: number | null;
  computers: number | null;
  desc: string;
  features: string[];
  holdDays: number | null;
  rows: SpecRow[];
  /** The billing terms on sale, shortest first (the plans read's, parsed at the boundary). */
  terms: BillingTerm[];
  /** This account's reduced price on the plan (its code); null without one, absent from an API that knows no codes. */
  sale?: PlanSale | null;
}

export function planCard(p: RawPlan): PlanCard {
  const t = p.text ?? {};
  const label = str(t.type_label, 60);
  const title = planTitle(p);
  return {
    id: p.id,
    family: p.family_id,
    title,
    label: label && label !== title ? label : '',
    tier: tierOf(p),
    mult: multOf(p),
    priceCents: isCount(p.price_cents_per_month) ? p.price_cents_per_month : null,
    computers: isCount(p.resources?.max_computers) ? (p.resources?.max_computers ?? null) : null,
    desc: str(t.description, 600),
    features: Array.isArray(t.features)
      ? t.features
          .filter((f) => typeof f === 'string' && f)
          .slice(0, 12)
          .map((f) => f.slice(0, 200))
      : [],
    holdDays: isCount(p.hold_days) ? p.hold_days : null,
    rows: planRows(p),
    terms: planTermsOf(p),
    ...(p.sale !== undefined ? { sale: p.sale } : {}),
  };
}

/** A plan the page can sell: an id, a family, a price above zero and a hold. */
export function validPlan(p: unknown): p is RawPlan {
  const r = p as Partial<RawPlan> | null | undefined;
  return !!(
    r &&
    typeof r.id === 'string' &&
    r.id &&
    typeof r.family_id === 'string' &&
    isCount(r.price_cents_per_month) &&
    r.price_cents_per_month > 0 &&
    isCount(r.hold_days)
  );
}

/** Plans in the catalogue's own order, then price. An id the read lists more than once (entries no column shows
 *  included) is no column: which entry it names would hang on the read's order, so it names none, as an exact link's
 *  id does (planByHandle: each plan once). */
function orderPlans(plans: readonly RawPlan[]): RawPlan[] {
  const seen = new Map<unknown, number>();
  for (const p of plans as readonly unknown[]) {
    const id = (p as { id?: unknown } | null | undefined)?.id;
    seen.set(id, (seen.get(id) ?? 0) + 1);
  }
  return plans
    .filter((p) => validPlan(p) && seen.get(p.id) === 1)
    .slice()
    .sort((a, b) => (num(a.sort_order) ?? 0) - (num(b.sort_order) ?? 0) || a.price_cents_per_month - b.price_cents_per_month);
}

/** One plan's answer in one row. A dash says which: a count of 0 is not included, a field left out is not listed. */
export type CompareCell =
  | { kind: 'value'; value: string | Word }
  | { kind: 'ai'; tier: AiTier | null; mult: number | null }
  | { kind: 'none'; why: 'notIncluded' | 'notListed' };

export interface CompareRow {
  id: commerceRules.PlanFactId;
  label: Key;
  /** The one grey line under the row's title. */
  hint: Key;
  cells: CompareCell[];
}

export interface CompareGroup {
  id: 'usage' | 'server' | 'network';
  label: Key;
  /** "00", "01": consecutive over the groups drawn. */
  num: string;
  rows: CompareRow[];
}

export interface Comparison {
  /** One column per plan. */
  plans: PlanCard[];
  /** The groups with a row any plan has, in the shown order. */
  groups: CompareGroup[];
}

/** Every plan fact sits in exactly one group (plan-compare.test.ts checks it against core's list). */
export const COMPARE_GROUPS: readonly { id: CompareGroup['id']; label: Key; facts: readonly commerceRules.PlanFactId[] }[] = [
  { id: 'usage', label: 'plans.group.usage', facts: ['ai'] },
  { id: 'server', label: 'plans.group.server', facts: ['cores', 'ram', 'disk', 'io', 'computers', 'snapshots'] },
  { id: 'network', label: 'plans.group.network', facts: ['net', 'aliases', 'boturls'] },
];

const FACT_HINT: Record<commerceRules.PlanFactId, Key> = {
  ai: 'plans.hint.includedAi',
  cores: 'plans.hint.cores',
  ram: 'plans.hint.ram',
  disk: 'plans.hint.disk',
  io: 'plans.hint.io',
  computers: 'plans.hint.computers',
  snapshots: 'plans.hint.snapshots',
  net: 'plans.hint.net',
  aliases: 'plans.hint.aliases',
  boturls: 'plans.hint.boturls',
};

/**
 * One plan's cell for a fact. The AI row is built here for every plan from the tier and the multiple, with core's rule for
 * the multiple: below 2 it says nothing, since an equal multiple does not prove an equal
 * allowance. So those plans show the tier word alone.
 */
function compareCell(p: RawPlan, id: commerceRules.PlanFactId): CompareCell {
  if (id === 'ai') {
    const tier = tierOf(p);
    const m = multOf(p);
    const mult = m !== null && m >= 2 ? m : null;
    return tier === null && mult === null ? { kind: 'none', why: 'notListed' } : { kind: 'ai', tier, mult };
  }
  const fact = commerceRules.planFacts(p).find((f) => f.id === id);
  if (!fact) return { kind: 'none', why: 'notListed' };
  if (fact.value === 0 && !fact.write) return { kind: 'none', why: 'notIncluded' };
  const row = planRows(p).find((r) => r.id === id);
  return row ? { kind: 'value', value: row.value } : { kind: 'none', why: 'notListed' };
}

/** The plans' facts: one column per plan, the facts as rows in numbered groups (the Plans view draws each column's rows
 *  in this order). A row no plan has, and a group with no row, is not drawn; the AI row always is (every plan has a tier). */
export function comparison(plans: readonly RawPlan[]): Comparison {
  const ordered = orderPlans(plans);
  const groups: CompareGroup[] = [];
  for (const g of COMPARE_GROUPS) {
    const rows: CompareRow[] = [];
    for (const id of g.facts) {
      const cells = ordered.map((p) => compareCell(p, id));
      if (id !== 'ai' && cells.every((c) => c.kind === 'none' && c.why === 'notListed')) continue;
      rows.push({ id, label: FACT_LABEL[id], hint: FACT_HINT[id], cells });
    }
    if (rows.length) groups.push({ id: g.id, label: g.label, num: String(groups.length).padStart(2, '0'), rows });
  }
  return { plans: ordered.map(planCard), groups };
}

/** Which plan the page suggests: the hand-off's plan (by family or version id). */
export function isSuggested(card: Pick<PlanCard, 'id' | 'family'>, want: string | null): boolean {
  return !!want && (want === card.family || want === card.id);
}

/** The subscription is on this column's version. plan_id is always a version id; a retired version of the same family is
 *  another plan, so it is not this column. */
export function isCurrentPlan(card: Pick<PlanCard, 'id' | 'family'>, sub: Pick<RawSub, 'plan_id' | 'plan'> | null | undefined): boolean {
  return !!sub && typeof sub.plan_id === 'string' && !!sub.plan_id && sub.plan_id === card.id;
}

/** A plan's price as its column shows it in large type: whole dollars when the cents are 0 ("$10"), else exact ("$12.50");
 *  `keepCents`: exact always (the row has a price with cents). The exact amount ("$10.00") is the checkout's. */
export function priceShort(c: unknown, keepCents = false): string {
  const exact = cents(c);
  // A row of cards says every price to one precision: when one of them has cents, all keep theirs ("$10.00" beside
  // "$24.16", never "$10").
  if (keepCents) return exact;
  // Whole dollars drop ".00" (before the isolate's closing mark in a right-to-left language: cents()).
  return isCount(c) && c % 100 === 0 ? exact.replace(/\.00(?=⁩?$)/, '') : exact;
}

/** The states of a server that still holds its plan (ended and wiped ones do not count as "your servers"). */
const PLAN_HOLDING = new Set(['active', 'provisioning', 'held', 'past_due', 'change_stuck', 'delivery_failed']);

/** The server runs this column's plan in another version: its record names the same family, its own version is not
 *  listed (`raw`), and this one is the only version of the family that is. A discount code swaps the listed version
 *  against the normal one, so a server bought before the code came, or with a code since used, is on this plan. */
function onSamePlan(card: Pick<PlanCard, 'id' | 'family'>, sub: Pick<RawSub, 'plan_id' | 'plan'>, raw: readonly CatalogueHandle[]): boolean {
  return (
    !!card.family && sub.plan?.family_id === card.family && typeof sub.plan_id === 'string' && !!sub.plan_id &&
    !raw.some((p) => p.id === sub.plan_id || p.family_id === sub.plan_id) && raw.filter((p) => p.family_id === card.family).length === 1
  );
}

/** How many of the account's servers are on this column's plan: its version (isCurrentPlan), or another version of the
 *  same plan while `raw`, the plans read, lists this one in its place, unless the listed one is an upgrade for it. */
export function serversOn(card: Pick<PlanCard, 'id' | 'family'>, subs: readonly RawSub[] | null | undefined, raw: readonly RawPlan[] = []): number {
  const on = (x: RawSub) => isCurrentPlan(card, x) || (onSamePlan(card, x, raw) && !upgradeCandidates(x, raw).some((p) => p.id === card.id));
  return (subs ?? []).filter((x) => x && PLAN_HOLDING.has(x.state) && on(x)).length;
}

/** The paid servers Upgrade a server offers (its server choice): those that can upgrade now (core's gate), in the list's order. A held one or one
 *  with a change running is left out; it is still counted on its plan. */
export function plansForSubs(subs: readonly RawSub[] | null | undefined, now: number = Date.now()): RawSub[] {
  return (subs ?? []).filter((x) => x && typeof x.id === 'string' && x.id && upgradeState(x, now) === 'ok');
}

/** The account's paid servers that still hold a plan (held, unpaid and setting up included): the Upgrade choice is
 *  offered once there is one, and says why none of them can upgrade now when none can. */
export function paidServers(subs: readonly RawSub[] | null | undefined): RawSub[] {
  return (subs ?? []).filter((x) => x && typeof x.id === 'string' && x.id && PLAN_HOLDING.has(x.state));
}

/** The precision a row of plan cards shows its prices in: cents on every card when any shown amount has cents. */
export function rowKeepsCents(amounts: readonly (number | null | undefined)[]): boolean {
  return amounts.some((c) => typeof c === 'number' && Number.isSafeInteger(c) && c % 100 !== 0);
}

/** Upgrade choices remain keyed by subscription, with collision suffixes from the actual server ids. */
export function subLabels(subs: readonly Partial<RawSub>[]): string[] {
  return serverDisplays(subs.map(subscriptionPresentation)).map((x) => x.label);
}

/** The plan handle a column's checkout link carries, buy and upgrade alike: the version id, only when it names this
 *  version alone in the catalogue (`raw`, the read the checkout drawer searches): no other entry has it as id or family.
 *  Else null, and the column has no action. Never the family: a family names whichever of its versions a later catalogue
 *  read lists first (a second version put on sale between). The column's
 *  link is exact (`links.checkout(kind, { plan, exact: true })`): the drawer opens that version id or says the plan is
 *  gone (planByHandle), so a family with two versions on sale never opens the other version. */
export function checkoutPlan(c: Pick<PlanCard, 'id'>, raw: readonly Pick<RawPlan, 'id' | 'family_id'>[]): string | null {
  const named = raw.filter((p) => p.id === c.id || p.family_id === c.id);
  return named.length === 1 && named[0]?.id === c.id ? c.id : null;
}

/** The catalogue entry the checkout drawer opens for a link's plan handle. An exact link (a Plans column's: `exact=true`)
 *  names a version: the entry with that id or none (the plan is gone), never an entry whose family has that name, in any
 *  later read of the catalogue. Any other link (a family hand-off, a website Get
 *  link) keeps the drawer's lookup: the first entry whose id or family is the handle. An exact id that a
 *  later read lists twice names none: which entry it opens would hang on that read's order.
 *  `family`: the plan an exact link's version is of. A discount code that came, was used or is over puts another version
 *  of the same plan on sale: an exact id no longer listed then opens the one version listed for that plan, at its own
 *  price (a list that knows no codes: gone, as before). */
export function planByHandle<P extends Pick<RawPlan, 'id' | 'family_id'> & { sale?: unknown }>(raw: readonly P[] | null | undefined, handle: string | null | undefined, exact = false, family: string | null = null): P | null {
  if (!raw || !handle) return null;
  if (!exact) return raw.find((p) => p.id === handle || p.family_id === handle) ?? null;
  const named = raw.filter((p) => p.id === handle);
  if (named.length > 0 || !family) return named.length === 1 ? (named[0] as P) : null;
  const same = raw.filter((p) => validPlan(p) && p.family_id === family);
  return same.length === 1 && same[0]!.sale !== undefined ? (same[0] as P) : null;
}

/** An entry of the catalogue read, as ownCatalogue judges plan_id against it. */
export type CatalogueHandle = Pick<RawPlan, 'id' | 'family_id'>;
const handlesOf = (plans: readonly Pick<PlanCard, 'id' | 'family'>[]): CatalogueHandle[] => plans.map((p) => ({ id: p.id, family_id: p.family }));

/** The catalogue's entry for the server's own plan: its version (plan_id), when the catalogue lists it. Never the
 *  subscription's own recorded terms, and nothing when the version is not on sale (the column's
 *  money figures are the catalogue's, as the checkout quote's are). plan_id must name that one entry by id and no entry by
 *  family, and the entry must be of the family the server's record names (when it names one): a plan_id the catalogue
 *  reads two ways, or a version of another family, names none. A plan_id that names only
 *  a family (an older record) names none either, even with one plan of the family on sale: the server may run another
 *  version of it; columnMode then offers no Upgrade on that family's columns. `raw` is the
 *  whole catalogue read, entries no column shows included (PlansSection passes it; the columns when left out): plan_id
 *  must be the id of one entry there and the family of none, the entry itself included, or the record may name a family. */
export function ownCatalogue<C extends Pick<PlanCard, 'id' | 'family'>>(sub: Pick<RawSub, 'plan_id' | 'plan'>, plans: readonly C[], raw: readonly CatalogueHandle[] = handlesOf(plans)): C | null {
  const id = sub.plan_id;
  if (typeof id !== 'string' || !id) return null;
  if (raw.filter((p) => p.id === id).length !== 1 || raw.some((p) => p.family_id === id)) return null;
  const named = plans.filter((p) => p.id === id || p.family === id);
  const own = named[0];
  if (named.length !== 1 || !own || own.id !== id) return null;
  const fam = sub.plan?.family_id;
  return typeof fam === 'string' && fam && own.family !== fam ? null : own;
}

/** What one plan's column offers for the server the plans speak about: Get (no server picked), Upgrade (a candidate),
 *  the server's own plan, or a plan it cannot move to. */
export type ColumnMode = 'get' | 'upgrade' | 'current' | 'notUp';

/** The column of the server's own plan: the catalogue's entry for it (ownCatalogue: its version), and no other. Never a sibling version of its family (never "on this plan" on
 *  v3 for a server on v2), and none while its version is off sale, even with one version of its family on sale (the
 *  server is not on that version, which may be an upgrade). */
export function isOwnColumn(card: Pick<PlanCard, 'id' | 'family'>, sub: Pick<RawSub, 'plan_id' | 'plan'>, plans: readonly Pick<PlanCard, 'id' | 'family'>[], raw?: readonly CatalogueHandle[]): boolean {
  const own = ownCatalogue(sub, plans, raw);
  return !!own && own.id === card.id;
}

/** Get with no server; `current` on the server's own column. When the own entry cannot be told (ownCatalogue none while
 *  plan_id names this column by id or family), the column may be the server's own version: no Upgrade there, since
 *  upgradeCandidates leaves out only an id equal to plan_id. A version off sale names no
 *  column: the one version its family has on sale is an upgrade when it gives more, else the server's current plan
 *  (onSamePlan), never "not an upgrade". */
export function columnMode(card: Pick<PlanCard, 'id' | 'family'>, target: RawSub | null | undefined, ups: ReadonlySet<string>, plans: readonly Pick<PlanCard, 'id' | 'family'>[], raw?: readonly CatalogueHandle[]): ColumnMode {
  if (!target) return 'get';
  if (ownCatalogue(target, plans, raw)) return isOwnColumn(card, target, plans, raw) ? 'current' : ups.has(card.id) ? 'upgrade' : 'notUp';
  if (card.id === target.plan_id || card.family === target.plan_id) return 'notUp';
  if (ups.has(card.id)) return 'upgrade';
  return onSamePlan(card, target, raw ?? handlesOf(plans)) ? 'current' : 'notUp';
}

/** A buy quote's paid server limit as the API sends it: `reached` always, `used` only for an unrestricted caller (a
 *  token limited to realms gets no `used`, since the count spans every realm of the account). */
export interface QuoteCap {
  max?: unknown;
  used?: unknown;
  reached?: unknown;
}

/**
 * The quote says the plan cannot be bought now: the account limit or no room on any host. `cap.reached` decides the limit
 * first, whatever `used` says. With no `reached` flag the counts decide only when both are readable; a missing count is
 * unknown, never 0 used, so the cause stays unnamed (buy.notNow). No cap at all: no room (only a host can block it).
 */
export function quoteBlock(q: { available?: unknown; cap?: QuoteCap | null } | null | undefined, place?: string | null): Word | null {
  if (!q || q.available !== false) return null;
  const cap = q.cap;
  // With a location chosen, "no room" is about that location: another one may have room.
  const noRoom = (): Word => (place ? word('loc.noRoomIn', { place }) : word('buy.noRoom'));
  if (!cap) return noRoom();
  // A limit of 0 has no number worth saying ("your limit of 0 paid servers"): the plain words.
  const atLimit = (): Word => (isCount(cap.max) && cap.max > 0 ? word('buy.limit', { max: cap.max }) : word('limitPlain'));
  if (cap.reached === true) return atLimit();
  if (cap.reached === false) return noRoom();
  if (isCount(cap.max) && isCount(cap.used)) return cap.used >= cap.max ? atLimit() : noRoom();
  return word('buy.notNow');
}

// ── Upgrade in place ────────────────────────────────────────────────────────────────

/**
 * The plans an active paid subscription can move to in place: core's one copy (the Market reads it too). Every field
 * of the server's own version kept or raised, one at least raised; never its own version or a refused plan.
 */
export const upgradeCandidates: (sub: RawSub | null | undefined, plans: readonly RawPlan[] | null | undefined, refused?: readonly string[]) => RawPlan[] =
  commerceRules.upgradeCandidates;

/** The AI line of an upgrade choice: "×N the free AI allowance" when the plan raises the multiple. */
export function upgradeAi(sub: RawSub, p: RawPlan): Word | null {
  const a = multOf(sub.plan) ?? 1;
  const b = multOf(p);
  return b && b > a ? word('up.includedAi', { n: b }) : null;
}

// ── Refusal words ───────────────────────────────────────────────────────────────────

export interface Refusal {
  reason?: string;
  kind?: string;
  code?: string;
  notSent?: boolean;
}

export interface AttemptWord {
  word: Word;
  /** The wallet is short: offer Add funds. */
  funds?: boolean;
  /** The price moved: the review asks again. */
  requote?: boolean;
  /** The offer changed: read it again. */
  gone?: boolean;
  /** A refusal of the chosen location (it has no room, or it left the list): back to the review, where another is chosen. */
  region?: boolean;
  /** A refusal of the chosen billing term (the plan no longer sells it): back to the review, where another is chosen. */
  term?: boolean;
  /** A reservation's renewal price must be confirmed: back to the review, where its auto-renew box shows that price. */
  renew?: boolean;
}

/** A refusal or a nothing-sent reason of a buy, pay or upgrade → words. Never the server's prose. */
export function attemptWords(r: Refusal | null | undefined, pay: boolean, recovery = false): AttemptWord | null {
  const reason = r?.reason;
  if (reason === 'unquoted' || reason === 'unquotable') return { word: word('requote'), requote: true };
  if (reason === 'accountChanged' || reason === 'account') return { word: word(pay ? 'subs.accountChanged' : 'buy.accountChanged') };
  if (reason === 'check' || reason === 'auth') return { word: word('buy.accountCheckErr') };
  if (reason === 'adopted') return { word: word('buy.adopted') };
  if (reason === 'heldUpgrade') return { word: word('up.heldOther') };
  if (reason === 'store' || reason === 'storage') return { word: word('buy.storeErr') };
  // No Web Locks: nothing was sent, and nothing can be sent safely from this browser.
  if (reason === 'noLocks') return { word: word('noLocks') };
  if (reason === 'timeout' || reason === 'expired') return { word: word('notSentSlow') };
  if (reason !== 'refused') return null;
  const kind = r?.kind;
  if (r?.notSent && (kind === 'auth' || kind === 'unknown' || !kind)) return { word: word(kind === 'auth' ? 'buy.accountCheckErr' : 'notSent') };
  switch (kind) {
    case 'funds':
      return { word: word('buy.noFundsPlain'), funds: true };
    case 'priceChanged':
      return { word: word('buy.priceChanged'), requote: true };
    case 'gone':
      return { word: word('buy.updated'), gone: true };
    // A refusal after Confirm: the plan card's blocked words plus what happened to the money.
    case 'limit':
      return { word: word('buy.limitRefused') };
    case 'capacity':
      return { word: word('buy.noRoomRefused') };
    case 'regionFull':
      return { word: word('loc.refusedFull'), region: true };
    case 'regionUnknown':
      return { word: word('loc.refusedUnknown'), region: true };
    case 'termGone':
      return { word: word('buy.termGone'), term: true };
    case 'rate':
      return { word: word('buy.rateLimited') };
    case 'permission':
      return {
        word: word(pay ? (recovery ? 'subs.recoveryNoPermission' : 'subs.noPermission') : 'buy.noPermission'),
      };
    case 'intent':
      return { word: word('buy.adopted') };
    default:
      return {
        word: word(pay ? (recovery ? 'subs.recoveryRefused' : 'subs.payRefused') : 'buy.refused'),
      };
  }
}

/** An upgrade refusal: words, or `reread` when only a fresh read of the subscription can say what is true. */
export function upgradeWords(r: Refusal | null | undefined): (AttemptWord & { reread?: boolean }) | null {
  if (!r || r.reason !== 'refused') return attemptWords(r, false, false);
  switch (r.code) {
    case 'PLAN_CHANGE_NOT_UPGRADE':
    case 'SUBSERVER_DORMANT':
      return { word: word('up.notUpgrade'), reread: true };
    case 'SUBSCRIPTION_PERIOD_ENDED':
      // Still active: it renews from the wallet by itself, and the API takes no payment for it, so no Pay now.
      return { word: word('up.ended'), reread: true };
    case 'HOST_UNAVAILABLE':
      return { word: word('up.host') };
    case 'NO_PAID_CAPACITY':
      return { word: word('up.noRoom') };
    case 'PLAN_NOT_AVAILABLE':
      return { word: word('up.gone'), reread: true };
    default: {
      const w = attemptWords(r, false, false);
      return w && w.word.k === 'buy.refused' ? { word: word('up.refused') } : w;
    }
  }
}

// ── Top up ──────────────────────────────────────────────────────────────────────────

const PRESETS = [10, 20, 50, 100];

export function methodsFor(av: { methods?: readonly TopUpMethod[] } | null | undefined): TopUpMethod[] {
  return (av?.methods ?? []).filter((m) => m && (m.key === 'card' || m.key === 'crypto'));
}

/** The preset amounts at least one method accepts (its whole-cent interval, as the gate). */
export function presets(methods: readonly TopUpMethod[]): number[] {
  return PRESETS.filter((n) => methods.some((m) => amountFits(`${n}.00`, m)));
}

/** The text is one of the quick amounts ("20", "20.00"): a picked amount, which the form may move to one the method takes. */
export function isPresetAmount(raw: unknown): boolean {
  const a = normalizeAmount(raw);
  return a !== null && PRESETS.some((n) => `${n}.00` === a);
}

/** "12.5" → "12.50"; null when it is not an amount. */
export function normalizeAmount(raw: unknown): string | null {
  const s = (raw == null ? '' : String(raw)).trim();
  if (!/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(s)) return null;
  if (!s.includes('.')) return `${s}.00`;
  const [whole, frac] = s.split('.');
  return `${whole}.${`${frac}00`.slice(0, 2)}`;
}

/** Whether an amount fits a method: core's whole-cent interval (commerceRules.topUpCents), the one the help
 *  text shows and the send checks again. */
export function amountFits(amount: string | null, m: TopUpMethod | null | undefined): boolean {
  if (!amount || amount === '0.00' || !m) return false;
  const c = Math.round(parseFloat(amount) * 100), range = commerceRules.topUpCents(m);
  return c >= range.min && c <= range.max;
}

/** A method's bounds as the form's help text shows them ("$5.50", "$10,000.00"): the interval the gate compares. */
export function boundsText(m: Pick<TopUpMethod, 'min' | 'max'>): { min: string; max: string } {
  const range = commerceRules.topUpCents(m);
  return { min: cents(range.min), max: cents(range.max) };
}

export interface TopUpError {
  code?: string;
  status?: number;
  pending?: boolean;
  kind?: string;
  framed?: boolean;
}

/**
 * A top-up machine's refusal as the words read it. A refusal before sending says its own reason by its code (an
 * account that left is ACCOUNT_CHANGED, core's refusal); one with no code (the payment lock not granted in time) is
 * NOT_SENT, "nothing was sent, try again", never "you switched accounts".
 */
export function topupErrorOf(e: unknown, pending = false): TopUpError {
  const x = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>;
  if (pending || x.pending === true || x.kind === 'pending') return { pending: true, ...(x.code === 'STANDALONE_HANDOFF' ? { code: x.code } : {}) };
  if (x.framed === true) return { code: 'FRAMED_ACTION_REFUSED' };
  if (x.notSent === true) return { code: typeof x.code === 'string' && x.code ? x.code : 'NOT_SENT' };
  return typeof x.code === 'string' ? { code: x.code } : {};
}

/**
 * The range an out-of-range refusal states, in USD as a method's own bounds are: the API's refusal answers with it
 * (`data.min_usd`, `data.max_usd`), and core's own refusal carries the bounds it checked (`min`, `max`). Null for any
 * other refusal and for a range that does not read as one (not two positive numbers, or no whole cent between them).
 */
export function refusedRange(e: unknown): Pick<TopUpMethod, 'min' | 'max'> | null {
  const x = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>;
  const inner = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
  const said = inner(inner(x.data).data);
  const [min, max] = x.code === 'PAYMENT_AMOUNT_OUT_OF_RANGE' ? [said.min_usd, said.max_usd] : x.code === 'OUT_OF_RANGE' ? [x.min, x.max] : [null, null];
  if (typeof min !== 'number' || typeof max !== 'number' || !Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || max < min) return null;
  const range = commerceRules.topUpCents({ min, max });
  return range.min <= range.max ? { min, max } : null;
}

/**
 * A method's range after a refusal stated one: the two ranges' common part, so the form never offers more than the
 * method list allows (its maximum can be lower than one payment's) nor less than the refusal's minimum. With no whole
 * cent in common the method list is the one that is out of date, and the stated range stands until it is read again.
 */
export function narrowedRange(listed: Pick<TopUpMethod, 'min' | 'max'>, stated: Pick<TopUpMethod, 'min' | 'max'> | null | undefined): Pick<TopUpMethod, 'min' | 'max'> {
  if (!stated) return { min: listed.min, max: listed.max };
  const both = { min: Math.max(listed.min, stated.min), max: Math.min(listed.max, stated.max) };
  const range = commerceRules.topUpCents(both);
  return range.min <= range.max ? both : { min: stated.min, max: stated.max };
}

export function topupWords(err: TopUpError | null | undefined): AttemptWord & { rekey?: boolean; unknown?: boolean } {
  const code = err?.code;
  // A framed Hub never sends a payment: nothing went out, and the way forward is the Hub in its own tab.
  if (code === 'FRAMED_ACTION_REFUSED' || err?.framed === true) return { word: word('top.framed') };
  // The standalone Hub's replay of a held top-up: refused unsent (payments are made in the served Hub), and the first
  // request is still unknown, so the hold stays.
  if (code === 'STANDALONE_HANDOFF' && err?.pending) return { word: word('top.handoff'), unknown: true };
  if (code === 'ACCOUNT_CHANGED' || code === 'NO_SHELL') return { word: word('accountChanged') };
  if (code === 'NOT_SENT') return { word: word('notSent') };
  if (code === 'BAD_CHECKOUT_URL') return { word: word('top.badUrl') };
  if (code === 'OUT_OF_RANGE' || code === 'PAYMENT_AMOUNT_OUT_OF_RANGE') return { word: word('top.range') };
  if (code === 'PAYMENT_VELOCITY_LIMIT_EXCEEDED') return { word: word('top.velocity') };
  if (code === 'PAYMENT_CHECKOUT_IN_PROGRESS') return { word: word('top.inProgress') };
  if (code === 'PAYMENT_IDEMPOTENCY_KEY_REUSED') return { word: word('top.again'), rekey: true };
  if (err?.status === 503) return { word: word('top.unavailable') };
  if (err?.status === 429) return { word: word('top.throttle') };
  if (err?.pending || err?.kind === 'pending') return { word: word('top.unknown'), unknown: true };
  return { word: word('top.failed') };
}

// ── AI usage ────────────────────────────────────────────────────────────────────────

const MAX_SERVERS = 24;
type Placements = ReadonlyMap<string, ServerPresentation | undefined>;

/** Usage owns the lanes. Current assignments supply names and the facts for unnamed servers. */
function usagePlacement(id: string, display: unknown, kind: ServerPresentation['kind'], current?: ServerPresentation): ServerPresentation {
  return { ...current, id, kind, display: current?.display || savedServerName(display) };
}

export interface UsageRow {
  id: string;
  name: string;
  ok: boolean;
  asOf: string | null;
  lanes: LaneReading[];
  plan: string | null;
  tier: AiTier | null;
  mult: number | null;
  bare: boolean;
  /** Family id of the plan to suggest for more AI. */
  suggest: string | null;
  bareNext: boolean;
  /** The subscription that can upgrade now. */
  sub: string | null;
  upPlan: string | null;
}

export interface Usage {
  servers: UsageRow[];
  truncated: boolean;
  more: string | null;
}

/**
 * The cheapest plan that gives more AI than a server on `tier` with multiple `mult` (null = the free allowance, ×1):
 * a higher AI tier, or a larger multiple. Equal public multiples are common, so the tier counts on its own.
 */
function moreAi(plans: readonly RawPlan[] | null | undefined, mult: number | null, tier: AiTier | null): RawPlan | null {
  let best: RawPlan | null = null;
  const base = mult ?? 1;
  const rank = commerceRules.aiRank(tier ?? 'free');
  for (const p of plans ?? []) {
    const m = multOf(p) ?? 1;
    const more = commerceRules.aiRank(p.ai_tier) > rank || m > base;
    if (!more || !isCount(p.price_cents_per_month) || p.price_cents_per_month <= 0 || typeof p.family_id !== 'string' || !p.family_id) continue;
    if (!best || p.price_cents_per_month < best.price_cents_per_month) best = p;
  }
  return best;
}

/**
 * Each server's lanes and plan, from the AI usage answer, the subscriptions and the catalogue. `kinds` says which
 * servers are free or rented (from the account's rentals). AI is sold only with a server: every "more" is a server plan
 * or a bare-metal machine.
 */
export function aiUsage(
  data: RawUsage | null | undefined,
  subs: readonly RawSub[] | null | undefined,
  plans: readonly RawPlan[] | null | undefined,
  kinds: Readonly<Record<string, 'free' | 'paid' | 'bare_metal'>> = {},
  placements?: Placements,
): Usage {
  const list = Array.isArray(data?.servers) ? data.servers : [];
  const out: UsageRow[] = [];
  const labels: ServerPresentation[] = [];
  const bySrv = new Map<string, RawSub>();
  for (const sub of subs ?? []) {
    if (sub && typeof sub.server_id === 'string' && !['terminated', 'host_wiped', 'delivery_failed'].includes(sub.state)) {
      const have = bySrv.get(sub.server_id);
      if (!have || sub.state === 'active') bySrv.set(sub.server_id, sub);
    }
  }
  for (const row of list) {
    const sv = row?.server;
    if (!sv || typeof sv.id !== 'string' || !HEX24.test(sv.id) || out.length >= MAX_SERVERS) continue;
    const sub = bySrv.get(sv.id) ?? null;
    const own = sub?.plan && typeof sub.plan === 'object' ? sub.plan : null;
    const plan = sub ? ((plans ?? []).find((p) => p && p.id === sub.plan_id) ?? null) : null;
    const lanes = readLanes(row.lanes);
    const mult = sub ? (multOf(own) ?? multOf(plan)) : null;
    const kind = !sub ? (kinds[sv.id] ?? null) : null;
    const bare = kind === 'bare_metal';
    const free = kind === 'free';
    const tier: AiTier | null = bare ? 'bare_metal' : free ? 'free' : (tierOf(own) ?? tierOf(plan));
    const sugg = sub ? moreAi(upgradeCandidates(sub, plans), mult, tier) : free ? moreAi(plans, null, 'free') : null;
    const current = sub ? subscriptionPresentation(sub) : placements?.get(sv.id);
    labels.push(usagePlacement(sv.id, sv.display_name, current?.kind ?? (bare ? 'dedicated' : free ? 'free' : 'server'), current));
    out.push({
      id: sv.id,
      name: '',
      ok: row.status === 'ok',
      asOf: typeof row.as_of === 'string' ? row.as_of : null,
      lanes: row.status === 'ok' ? lanes : [],
      plan: (own && str(own.title, 120)) || (plan && planTitle(plan)) || null,
      tier,
      // Shown from ×2 up only, as in the plan comparison: an equal public multiple proves no larger allowance.
      mult: !bare && mult !== null && mult >= 2 ? mult : null,
      bare,
      suggest: sugg ? sugg.family_id : null,
      bareNext: !bare && !sugg && !!sub && !!sub.plan && Array.isArray(plans),
      sub: sub && upgradeState(sub) === 'ok' ? sub.id : null,
      upPlan: sub && sugg ? sugg.id : null,
    });
  }
  serverDisplays(labels).forEach((label, i) => { out[i]!.name = label.label; });
  const more = out.length ? null : moreAi(plans, null, 'free');
  return {
    servers: out,
    truncated: data?.truncated === true || list.length > out.length,
    more: more ? more.family_id : null,
  };
}

/** The free server's name for "Your free server X stays as it is"; null when none is known. */
export function freeName(data: RawUsage | null | undefined, kinds: Readonly<Record<string, string>>, placements?: Placements): string | null {
  for (const row of data?.servers ?? []) {
    const sv = row?.server;
    if (sv && typeof sv.id === 'string' && kinds[sv.id] === 'free') return serverDisplay(usagePlacement(sv.id, sv.display_name, 'free', placements?.get(sv.id))).label;
  }
  return null;
}

/** Time for "as of" lines. */
export function asOf(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : formatDateTime(d);
}

// ── Server codes to refusals ────────────────────────────────────────────────────────

/** A definitive money answer's code (and status) as a refusal kind for attemptWords. */
export function refusalFromCode(code: string | undefined, status?: number): Refusal {
  if (status === 429 || code === 'RATE_LIMITED') return { reason: 'refused', kind: 'rate', code };
  if (status === 403 || code === 'FORBIDDEN') return { reason: 'refused', kind: 'permission', code };
  switch (code) {
    case 'PLAN_NOT_AVAILABLE':
      return { reason: 'refused', kind: 'gone', code };
    case 'INSUFFICIENT_BALANCE':
      return { reason: 'refused', kind: 'funds', code };
    case 'CHARGE_EXCEEDS_MAX':
    case 'CHARGE_CONFIRMATION_REQUIRED':
    case 'SETUP_FEE_CONFIRMATION_REQUIRED':
      return { reason: 'refused', kind: 'priceChanged', code };
    case 'PAID_SUBSERVER_LIMIT_REACHED':
      return { reason: 'refused', kind: 'limit', code };
    case 'NO_PAID_CAPACITY':
    case 'HOST_UNAVAILABLE':
      return { reason: 'refused', kind: 'capacity', code };
    case 'NO_PAID_CAPACITY_IN_REGION':
      return { reason: 'refused', kind: 'regionFull', code };
    case 'PAID_REGION_UNKNOWN':
      return { reason: 'refused', kind: 'regionUnknown', code };
    case 'BILLING_TERM_NOT_AVAILABLE':
      return { reason: 'refused', kind: 'termGone', code };
    case 'IDEMPOTENCY_INTENT_MISMATCH':
      return { reason: 'refused', kind: 'intent', code };
    default:
      return { reason: 'refused', kind: 'refused', code };
  }
}

/** A Market (rent or reserve) refusal → words. `totalCents` is the server's re-quote when it sent one. */
export function marketWords(code: string | undefined, status?: number, totalCents?: number | null): AttemptWord {
  if (status === 429 || code === 'RATE_LIMITED') return { word: word('mkt.tooMany') };
  if (code === 'ACCOUNT_BANNED') return { word: word('mkt.suspended') };
  switch (code) {
    case 'CHARGE_EXCEEDS_MAX':
    case 'CHARGE_CONFIRMATION_REQUIRED':
    case 'SETUP_FEE_CONFIRMATION_REQUIRED':
      return {
        word: totalCents != null ? word('mkt.priceChanged', { total: cents(totalCents) }) : word('mkt.priceChangedNoQuote'),
        requote: true,
      };
    // The code was used or ended in the same second: the price is read again (data.ts) and agreed to again.
    case 'SALE_CODE_STATE':
      return { word: word('mkt.priceChangedNoQuote'), requote: true };
    case 'INVALID_DURATION':
      return { word: word('mkt.invalidDuration'), gone: true };
    case 'INSUFFICIENT_BALANCE':
      return { word: word('mkt.insufficient'), funds: true };
    case 'OUT_OF_STOCK':
      return { word: word('mkt.outOfStock') };
    case 'OFFER_UNAVAILABLE':
      return { word: word('mkt.offerGone'), gone: true };
    case 'SERVER_UNAVAILABLE':
      return { word: word('mkt.justTaken') };
    case 'IDEMPOTENCY_INTENT_MISMATCH':
      return { word: word('mkt.intentMismatch') };
    case 'PRICING_INVALID':
      return { word: word('mkt.pricingInvalid') };
    case 'NO_PRICING':
      return { word: word('mkt.noPricing') };
    // Auto-renew asked for without confirming a renewal price that differs from the first payment: the drawer shows the
    // price the server sent, and the next Confirm confirms it.
    case 'AUTO_RENEW_CONFIRMATION_REQUIRED':
      return { word: word('mkt.renewAsk'), renew: true };
    default:
      return { word: word('mkt.failedGeneric') };
  }
}

/**
 * The market row a purchase may be built from: the row read for this target's own item, with a term chosen. A row of
 * any other listing (an earlier answer kept while a new read is out) is never one: a purchase built from it would buy
 * that other server (kept even though the drawer remounts per item). Nor is a row that cannot price
 * the chosen term (a link's term the listing does not offer, or a total that does not parse): with no purchase the
 * drawer shows the price error with Try again, instead of waiting for a quote that never comes. `held`: core holds an
 * unresolved purchase of exactly this item and term; it recovers from its own kept request (key, ceiling), so its
 * outcome is shown whatever the row's price says. Only a fresh purchase needs one.
 */
export function purchaseRow(
  row: commerceRules.MarketRow | null | undefined,
  item: string | null | undefined,
  days: number | null,
  held = false,
): commerceRules.MarketRow | null {
  if (!row || days === null || !item || row.id !== item) return null;
  if (!held && commerceRules.quoteFor(row, String(days))?.totalCents == null) return null;
  return row;
}

/**
 * A kept request's name in a URL: 64 bits (16 hex) of SHA-256 over its key. Never the key itself, which is the money
 * send's idempotency key and stays out of URLs and history.
 */
export async function heldRef(key: string): Promise<string> {
  const d = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  return Array.from(d.subarray(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * The kept request a URL's fingerprint names, among this kind's kept requests (`refs`: key -> fingerprint). Exactly one
 * match is the pick; two or more name none (`shared`), the same as a handle two subscriptions share, never the first.
 */
export function pickHeld<U extends { key: string; target: { kind: string } }>(
  unknowns: readonly U[],
  refs: ReadonlyMap<string, string>,
  kind: string,
  ref: string,
): { entry: U | undefined; shared: boolean } {
  const named = unknowns.filter((u) => u.target.kind === kind && refs.get(u.key) === ref);
  return { entry: named.length === 1 ? named[0] : undefined, shared: named.length > 1 };
}

/** A read the Hub refused itself and sent nowhere, which a retry cannot change: an access-key session asking for an
 *  account-only route (TOKEN_SESSION_REFUSED) or a route its key lacks the right for (TOKEN_LACKS). Its state says why
 *  (kit errorWords) and offers no "Try again". */
export function refusedHere(error: unknown): boolean {
  if (!error) return false;
  const info = errorInfo(error);
  return info.outcome === 'not_sent' && (info.code === 'TOKEN_SESSION_REFUSED' || info.code === 'TOKEN_LACKS');
}

/** The Plans view's reading order, independent of the wallet's question order. */
export const planQuestions = ['planShared', 'planRun', 'planFree', 'freeServer', 'upgrade', 'planPay', 'autoRenew', 'aiAllowance', 'planData'] as const;
/** Wallet & usage: paying first; choosing a plan (planShared, planRun) is asked on Plans. */
export const walletQuestions = ['planPay', 'addFunds', 'autoRenew', 'retrySafe', 'walletCredit', 'planFree', 'freeServer', 'upgrade', 'aiAllowance', 'planData'] as const;
