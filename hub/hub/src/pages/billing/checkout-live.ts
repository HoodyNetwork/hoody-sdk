// The Checkout drawer on core's commerce machines (live pages). Core owns every money rule: the idempotency key is
// minted, stored and read back before a send and kept until a definitive answer; an unknown outcome is never resent
// under a new key, only replayed with the same one (buy / pay / upgrade) or read back (rent / reserve). This file only
// turns a machine's answers into the drawer's quote and events.
import { serverFragment, serverDisplay, type commerce, commerceRules, type ErrorInfo } from '@core';
import type { CheckoutKind, CheckoutQuote, QuoteLine } from './checkout-logic';
import { cents, day, quoteBlock, termOffer, termSentence, type NamedTermKeys, type QuoteCap } from './logic';
import { placeName } from './plans-regions';
import { splitTerm } from './servers/logic';
import type { Change, SendData } from './settle';
import type { Word } from './types';

type Rec = Record<string, unknown>;
const rec = (x: unknown): Rec => (x && typeof x === 'object' ? (x as Rec) : {});
const str = (x: unknown): string | null => (typeof x === 'string' && x ? x : null);
const count = (x: unknown): number | null => (typeof x === 'number' && Number.isInteger(x) && x >= 0 ? x : null);

export interface QuoteEnv {
  /** The general wallet; null when it could not be read. */
  generalCents: number | null;
  /** Referral credit; 0 when there is none. Spent first on servers. */
  referralCents: number;
  /** What the purchase can spend: general + Referral credit; null while general is unknown. */
  spendableCents: number | null;
  /** The time of that wallet read. */
  balanceRead?: number;
  /** The server an upgrade changes, for its warnings. */
  server: string;
  /** Buy a plan: the chosen location's name, when one is chosen (a "no room" quote is then about that location). */
  placeName?: string | null;
  /** Buy a plan: the location code the attempt asks for (a kept request's own); null: Automatic. */
  region?: string | null;
  /** Buy a plan: the billing term (months) the attempt asks for (a kept request's own); a price for another term is
   *  blocked. null or absent for the other kinds. */
  termMonths?: number | null;
  /** Pay / upgrade: the subscription's longest billing term in play now (its current term, or a switch it has scheduled);
   *  null when unknown. */
  subTermMonths?: number | null;
  /** Upgrade: the term the subscription's next renewal bills (a switch it has scheduled, else its current term): the
   *  term an upgrade's fall back to monthly is about. null when unknown. */
  subRenewTermMonths?: number | null;
  /** Upgrade: the subscription's whole id (its quote names it). */
  subId?: string | null;
}

/** The wallet lines: the general wallet, then Referral credit when there is some (used first). */
function walletLine(env: QuoteEnv): QuoteLine[] {
  if (env.generalCents === null) return [];
  const general: QuoteLine = { label: 'buy.wallet', cents: env.generalCents };
  return env.referralCents > 0 ? [general, { label: 'buy.referral', cents: env.referralCents }] : [general];
}

// The term sentences' whole keys for the standard terms (one name per term: "renews yearly", never "every 12 months"
// beside "Yearly"); any other length keeps the count key.
const BUY_THEN: NamedTermKeys = { 3: 'buy.thenTermQuarterly', 12: 'buy.thenTermYearly' };
const UP_THEN: NamedTermKeys = { 3: 'up.thenTermQuarterly', 12: 'up.thenTermYearly' };
const UP_FALLBACK: NamedTermKeys = { 3: 'up.fallbackMonthlyQuarterly', 12: 'up.fallbackMonthlyYearly' };

/** A buy / pay / upgrade quote as the drawer shows it. */
export function attemptQuote(kind: CheckoutKind, q: commerce.AttemptQuote, env: QuoteEnv): CheckoutQuote {
  const charge = q.charge_cents;
  // A buy's own term fields (core already refused a buy quote that fails them: BAD_QUOTE); an upgrade's, when they read.
  const bt = kind === 'buy' ? commerceRules.parseBuyQuote(q) : null;
  const up = kind === 'upgrade' ? commerceRules.parseUpgradeQuote(q, env.subId ?? undefined) : null;
  const toPlan = kind === 'upgrade' ? commerceRules.parseUpgradePlan(q) : null;
  const first: QuoteLine =
    kind === 'upgrade'
      ? { label: 'co.upgradeDifference', cents: charge }
      : bt && bt.savingsCents > 0
        ? // A term with a saving: the plan at its list price for the term, then the saving, then what is charged.
          { label: 'buy.planForTerm', vars: { count: bt.termMonths }, cents: bt.listCents }
        : { label: 'co.plan', cents: kind === 'buy' ? (bt && bt.termMonths > 1 ? bt.chargeCents : (q.price_cents_per_month ?? charge)) : charge };
  const saving: QuoteLine[] = bt && bt.savingsCents > 0 ? [{ label: 'buy.savings', cents: bt.savingsCents, tone: 'ok', ...(termOffer(bt) ? { note: termOffer(bt)! } : {}) }] : [];
  const notes: Word[] = kind === 'buy' ? [{ k: 'co.newServer' }] : [];
  // What the term pays for and how it renews (at today's rate: a renewal is quoted again when it comes).
  if (bt) {
    const until = day(bt.paidThrough);
    if (until && bt.termMonths > 1) notes.push({ k: 'buy.paidUntilEff', v: { date: until, eff: cents(bt.effectiveCentsPerMonth) } });
    // Paid monthly: the answer's own end of the month is the day it renews, at the monthly price.
    if (until && bt.termMonths === 1) notes.push({ k: 'co.renewsFromWallet', v: { date: until, price: cents(bt.chargeCents) } });
    if (bt.termMonths > 1) notes.push(termSentence('buy.thenTerm', bt.termMonths, BUY_THEN, { charge: cents(bt.chargeCents) }));
  }
  // An upgrade keeps the period paid; its renewal goes on at its term, or monthly when the new plan does not sell it.
  // That fall back is a warning (the person loses the term's price), named by the term the next renewal was to bill:
  // a scheduled switch's, else the running one (the API decides the fall back on that term, not on the period's own).
  let fallback: Word | null = null;
  if (up) {
    const until = day(q.paid_through);
    const lost = env.subRenewTermMonths ?? up.termMonths;
    if (until && up.fallsBackToMonthly) fallback = termSentence('up.fallbackMonthly', lost, UP_FALLBACK, { date: until, charge: cents(up.renewalChargeCents) });
    else if (until) notes.push(termSentence('up.thenTerm', up.renewalTermMonths, UP_THEN, { date: until, charge: cents(up.renewalChargeCents) }));
  }
  // A payment of a held server pays one month: a longer term it had ends, and it renews monthly. A recovery (a payment
  // that already went through, resuming the server) charges nothing and keeps the running term: no such note.
  if (kind === 'pay' && q.recovery !== true && env.subTermMonths && env.subTermMonths > 1) notes.push({ k: 'subs.payMonthly', v: { count: env.subTermMonths } });
  const warnings: Word[] =
    kind === 'upgrade'
      ? [
          ...(fallback ? [fallback] : []),
          { k: 'up.downtime', v: { server: serverFragment(env.server) || serverDisplay({ kind: 'paid' }).label } },
          { k: 'up.oneWay', v: { server: serverFragment(env.server) || serverDisplay({ kind: 'paid' }).label } },
        ]
      : [];
  // A price that came back for another place than the one asked for is not this purchase's price: Confirm stays shut
  // until a new read names the place asked for. The words name what the answer said.
  // A price for a chosen place whose answer names no place it can read is not proven to be that place's price either.
  const place = kind === 'buy' ? commerceRules.paidPlace(q.region) : null;
  const elsewhere = kind === 'buy' && !!env.region && !!place && place.region !== env.region;
  const unread = kind === 'buy' && !!env.region && !place;
  // The same for the billing term: a price for another term than the one asked for (or one that names none it can read)
  // is not this purchase's price.
  const asked = env.termMonths ?? 1;
  const echoed = commerceRules.termMonths(q.term_months) ? q.term_months : null;
  const termOther = kind === 'buy' && echoed !== null && echoed !== asked;
  const termUnread = kind === 'buy' && echoed === null;
  return {
    chargeCents: charge,
    lines: [first, ...saving, { label: 'buy.chargeNow', cents: charge, strong: true }, ...walletLine(env)],
    balanceCents: env.spendableCents,
    ...(env.balanceRead ? { balanceRead: env.balanceRead } : {}),
    notes,
    blocked: termOther
      ? { k: 'term.mismatch', v: { count: echoed } }
      : termUnread
        ? { k: 'term.unread' }
        : elsewhere
          ? { k: 'loc.mismatch', v: { got: placeName(place), asked: env.placeName || String(env.region).toUpperCase() } }
          : unread
            ? { k: 'loc.unread', v: { asked: env.placeName || String(env.region).toUpperCase() } }
            : quoteBlock(q as { available?: unknown; cap?: QuoteCap | null }, kind === 'buy' ? env.placeName : null),
    warnings,
    // The quote's own place: the chosen location, or where Automatic would place the server right now.
    ...(kind === 'buy' ? { place } : {}),
    ...(toPlan ? { toPlan } : {}),
    ...(up ? { renews: { termMonths: up.renewalTermMonths, chargeCents: up.renewalChargeCents } } : {}),
  };
}

/** A rent / reserve quote from the listing row's own price maps. null: this term cannot be quoted. */
export function purchaseQuote(
  row: commerceRules.MarketRow,
  days: string,
  env: QuoteEnv,
  requote?: { days: string; totalCents: number } | null,
): CheckoutQuote | null {
  const q = commerceRules.quoteFor(row, days);
  if (!q || q.totalCents === null) return null;
  // The server's re-quote is the ceiling the next send carries: the summary shows it, not the listing's old total.
  if (requote && requote.days === days) {
    return {
      chargeCents: requote.totalCents,
      lines: [{ label: 'mkt.bdTotal', cents: requote.totalCents, strong: true }, ...walletLine(env)],
      balanceCents: env.spendableCents,
      notes: [{ k: 'co.ceiling', v: { amount: cents(requote.totalCents) } }, { k: row.kind === 'offer' ? 'mkt.preorderProtect' : 'mkt.noRefunds' }],
      blocked: null,
      warnings: [],
    };
  }
  // The inspector's split (a stock tier's setup is its total less the rental); a part that cannot be derived is left out.
  const { rental, setup } = splitTerm({ priceCents: q.priceCents, feeCents: q.feeCents, totalCents: q.totalCents });
  const lines: QuoteLine[] = [
    ...(rental !== null ? [{ label: 'mkt.bdRental', cents: rental } as const] : []),
    ...(setup !== null ? [{ label: 'mkt.bdSetup', cents: setup } as const] : []),
    { label: 'mkt.bdTotal', cents: q.totalCents, strong: true },
    ...walletLine(env),
  ];
  return {
    chargeCents: q.totalCents,
    lines,
    balanceCents: env.spendableCents,
    notes: [{ k: 'co.ceiling', v: { amount: cents(q.totalCents) } }, { k: row.kind === 'offer' ? 'mkt.preorderProtect' : 'mkt.noRefunds' }],
    blocked: null,
    warnings: [],
  };
}

/** One buy / pay / upgrade answer as a change outcome: only a definitive refusal is `failed`. */
export function attemptChange(r: commerce.AttemptConfirm, errorCode: string | null, info?: ErrorInfo | null): Change<SendData> {
  if (r.ok) {
    const op = rec(r.result.operation);
    const sub = rec(r.result.subscription);
    return {
      outcome: 'done',
      data: {
        // The real debit of the operation; the ceiling is only what the person authorised and may be higher.
        chargedCents: count(op.charge_cents),
        at: str(op.created_at) ?? str(op.at),
        replayed: r.result.replayed,
        setupFailed: r.result.failed,
        ref: str(op.id) ?? str(sub.id),
        until: str(sub.paid_through),
        place: commerceRules.paidPlace(sub.region),
        sub: str(sub.id),
      },
    };
  }
  // An earlier retained attempt was adopted, or the kept one a resend was for vanished (answered or dropped
  // elsewhere): either may have been charged, so it is unknown, never "nothing charged".
  if (r.reason === 'unknown' || r.reason === 'adopted' || r.reason === 'gone') return { outcome: 'pending' };
  // No Web Locks in this browser: nothing was sent, and the drawer says why.
  if (r.reason === 'noLocks') return { outcome: 'not_sent', code: 'noLocks' };
  // Another upgrade of this server, to another plan, is stored and unresolved: nothing was sent, and the drawer says why.
  if (r.reason === 'heldUpgrade') return { outcome: 'not_sent', code: 'heldUpgrade' };
  // Nothing was sent, and why (took too long, the request could not be saved, the account changed…): the drawer words it.
  if (r.notSent || !r.definitive) return { outcome: 'not_sent', code: r.reason };
  return { outcome: 'failed', code: errorCode ?? undefined, ...(info ? { info } : {}) };
}

/** A rent / reserve machine state as a change outcome; null while nothing has settled. */
export function purchaseChange(s: commerce.PurchaseSnapshot): Change<SendData> | null {
  switch (s.state) {
    case 'confirmed': {
      const rc = rec(s.receipt);
      const rental = rec(rc.rental);
      return {
        outcome: 'done',
        data: {
          chargedCents: count(rental.total_paid_cents) ?? count(rc.total_paid_cents) ?? count(rc.charge_cents),
          at: str(rc.created_at) ?? str(rental.created_at),
          replayed: s.replayed,
          readyBy: str(rc.ready_by) ?? str(rental.ready_by),
          serverId: str(rental.server_id),
        },
      };
    }
    case 'indeterminate':
      return { outcome: 'pending' };
    case 'not-found':
      return { outcome: 'failed', code: 'NOT_FOUND' };
    case 'failed': {
      const f = s.failure;
      return {
        outcome: 'failed',
        code: f?.code ?? undefined,
        ...(f?.info ? { info: f.info } : {}),
        data: { totalCents: f?.requoteCents ?? null, balanceCents: f?.availableCents ?? undefined },
      };
    }
    default:
      return null;
  }
}
