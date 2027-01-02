// What an upgrade costs beside what the server costs now: the server's own prices, never those of a new server (a code for one
// does not count here). The plan asked for costs what the quote says; without a quote it has a price only where the plan list
// can know it, never the normal one as if it were theirs.
import type { CheckoutQuote } from '../checkout-logic';
import { atListPrice, mayBeCode } from '../logic';
import type { BillingTerm, PlanTerms, RawPlan, RawSub } from '../types';

/** The server that is upgraded, the plan asked for, and the order's quote; null while there is none, and where none is asked
 *  for (the window "Get a server"). */
export interface UpgradeOf {
  sub: RawSub;
  plan: RawPlan;
  quote: CheckoutQuote | null;
}

/** A plan's price a month and its billing terms, for one server. */
export interface OwnPrice {
  month: number;
  terms: BillingTerm[];
}

export interface UpgradeCosts {
  /** What the server costs on the plan it has; null: not known. */
  now: OwnPrice | null;
  /** What it will cost on the plan asked for; null: only a quote can say. */
  to: OwnPrice | null;
  /** The term the plan asked for is paid at (months); null: by the month. */
  term: number | null;
}

const longer = (months: number | null | undefined): number | null => (months && months > 1 ? months : null);
/** Only the entry of the term it is paid at; none: the price a month counts. Any other entry would be shown in its place. */
const atTerm = (terms: readonly BillingTerm[], term: number | null): BillingTerm[] => terms.filter((x) => term !== null && x.termMonths === term);

/** A plan's price on an upgrade as far as the plan list tells it; null where only a quote can. The list shows the price with a
 *  code, which does not count, and then not the permanent discount, which does. A server bought in a sale may keep one. */
export function listedPrice(sub: RawSub, plan: RawPlan, plans: readonly RawPlan[], term: number | null = null): OwnPrice | null {
  const pays = sub.plan?.price_cents_per_month;
  const own = plans.find((p) => p.family_id === sub.plan?.family_id);
  if (mayBeCode(plan) || !pays || !own || pays < atListPrice(own).price_cents_per_month) return null;
  return { month: plan.price_cents_per_month, terms: atTerm(plan.terms ?? [], term) };
}

export function upgradeCosts(sub: RawSub, plan: RawPlan, quote: CheckoutQuote | null, plans: readonly RawPlan[]): UpgradeCosts {
  const month = sub.plan?.price_cents_per_month;
  const own = sub.terms;
  const runs = longer(own?.nextTermMonths ?? own?.termMonths);
  const renews = quote?.renews;
  const term = renews ? longer(renews.termMonths) : runs;
  // What it has now stands at the term it renews at, also where the other plan does not sell that term.
  const now = month ? { month, terms: atTerm(own?.planTerms.length ? own.planTerms : own?.renewal ? [own.renewal] : [], runs) } : null;
  // An older API's quote names no plan: then the list is asked too.
  if (!quote?.toPlan) return { now, to: listedPrice(sub, plan, plans, term), term };
  const to = quote.toPlan.price_cents_per_month;
  if (!renews || term === null) return { now, to: { month: to, terms: [] }, term };
  // The plan's own entry when it is the same money: it also knows the offer ("2 months free").
  const same = [...(plan.terms ?? []), ...(plan.sale?.listTerms ?? [])].find((x) => x.termMonths === term && x.chargeCents === renews.chargeCents);
  const full = Math.max(to * term, renews.chargeCents);
  const entry: BillingTerm = same ?? {
    termMonths: term, billedMonths: term, freeMonths: 0, discountPercent: 0,
    listCents: full, chargeCents: renews.chargeCents, savingsCents: full - renews.chargeCents, effectiveCentsPerMonth: Math.floor(renews.chargeCents / term),
  };
  return { now, to: { month: to, terms: [entry] }, term };
}

/** What the plan asked for will cost this server a month, at the term it pays at; null: only a quote can say. */
export function upgradeMonth(sub: RawSub, plan: RawPlan, quote: CheckoutQuote | null, plans: readonly RawPlan[]): number | null {
  const { to, term } = upgradeCosts(sub, plan, quote, plans);
  return to && (to.terms.find((x) => x.termMonths === term)?.effectiveCentsPerMonth ?? to.month);
}

/** What an upgrade may raise beside the resources (core's upgradeCandidates). */
const COUNTS = ['max_proxy_aliases', 'max_bot_urls', 'max_storage_shares', 'ai_tier'] as const;

/** Two versions of a plan give the same: every resource, and every other figure that both of them state. */
export function sameFigures(a: PlanTerms, b: PlanTerms | undefined): boolean {
  if (!a.resources || !b?.resources) return false;
  const [x, y] = [a.resources, b.resources];
  if ([...new Set([...Object.keys(x), ...Object.keys(y)])].some((k) => x[k] !== y[k])) return false;
  const [p, q] = [a, b] as [Readonly<Record<string, unknown>>, Readonly<Record<string, unknown>>];
  return COUNTS.every((k) => p[k] === undefined || q[k] === undefined || p[k] === q[k]);
}
