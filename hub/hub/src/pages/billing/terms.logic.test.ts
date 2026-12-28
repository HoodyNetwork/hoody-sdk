// Vitest: billing terms on the billing page. The Plans view's term row and card prices, the subscriptions' renewal words
// and price column, the checkout's quote lines and its term echo guard, the compare table's price row, and the proof of
// a billing-term change. Rows are built from the API's own shapes and parsed by the page's boundary (withPlanTerms,
// withSubTerms), as a live read would hand them over.
import { describe, expect, it } from 'vitest';
import strings from './strings.en.json';
import { attemptQuote } from './checkout-live';
import { billingTermProves, withPlanTerms, withSubTerms } from './data';
import { cardTerm, cardTermLines, pickTerm, day, planCard, subRows, switchableTerms, termName, termOffer, termShortPrice, termUnion } from './logic';
import { planPrices, priceCell } from './plans-compare-logic';
import type { RawPlan, RawSub, Word } from './types';

type Rule = readonly [number, number?, number?];
/** The API's billing term for a monthly price and a rule, as the API's quote answer states it. */
const view = (price: number, [m, free = 0, off = 0]: Rule) => {
  const subtotal = price * (m - free);
  const charge = off > 0 ? Math.floor((subtotal * (100 - off)) / 100) : subtotal;
  return { term_months: m, billed_months: m - free, free_months: free, discount_percent: off, list_cents: price * m, charge_cents: charge, savings_cents: price * m - charge, effective_cents_per_month: Math.floor(charge / m) };
};
const rawPlan = (id: string, price: number, rules: readonly Rule[]): RawPlan =>
  withPlanTerms({ id, family_id: `fam-${id}`, price_cents_per_month: price, hold_days: 7, sort_order: 1, text: { title: id, type_label: 'Shared server', description: '' }, resources: { cpu_cores: 2, ram_gb: 4, disk_limit_gb: 60, max_computers: 3 }, billing_terms: rules.map((r) => view(price, r)) }) as RawPlan;
const SMALL = rawPlan('small', 1500, [[1], [3, 0, 5], [12, 2]]);
const BIG = rawPlan('big', 3000, [[1]]);
const ONLY12 = rawPlan('only12', 2000, [[12, 2]]);

const ISO = '2027-01-25T00:00:00.000Z';
const rawSub = (o: Partial<RawSub> & Record<string, unknown>, rules: readonly Rule[] = [[1], [3, 0, 5], [12, 2]]): RawSub => {
  const term = (o.billing_term_months as number) ?? 1;
  const next = (o.next_billing_term_months as number | null) ?? null;
  const want = next ?? term;
  const rule = rules.find((r) => r[0] === want);
  return withSubTerms({
    id: 'a1b2c3d4e5f60718293a4b01',
    state: 'active',
    server_id: 'srv',
    server_name: 'n12',
    plan_id: 'small',
    plan: { title: 'Small', price_cents_per_month: 1500, billing_terms: rules.map((r) => view(1500, r)) },
    paid_through: ISO,
    auto_renew: true,
    active_operation_id: null,
    renewal: rule ? { ...view(1500, rule), falls_back_to_monthly: false } : { ...view(1500, [1]), falls_back_to_monthly: want > 1 },
    ...o,
  } as RawSub);
};

/** A word as English text, the way the page says it (count picks _one / _other). */
const en = strings as Record<string, string>;
function say(w: Word | null): string {
  if (!w) return '';
  const v = (w.v ?? {}) as Record<string, unknown>;
  const key = typeof v.count === 'number' && en[`${w.k}_other`] !== undefined ? `${w.k}_${v.count === 1 ? 'one' : 'other'}` : w.k;
  const text = en[key];
  if (text === undefined) throw new Error(`no English for ${key}`);
  return text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k]));
}

describe('term names and offers', () => {
  it('names the common lengths, counts any other; offers are standalone words', () => {
    expect([1, 3, 6, 12, 24, 18].map((m) => say(termName(m)))).toEqual(['Monthly', 'Quarterly', 'Every 6 months', 'Yearly', '2 years', '18 months']);
    expect(say(termOffer({ freeMonths: 2, discountPercent: 0 }))).toBe('2 months free');
    expect(say(termOffer({ freeMonths: 1, discountPercent: 0 }))).toBe('1 month free');
    expect(say(termOffer({ freeMonths: 0, discountPercent: 5 }))).toBe('5% off');
    expect(say(termOffer({ freeMonths: 4, discountPercent: 10 }))).toBe('4 months free + 10% off');
    expect(termOffer({ freeMonths: 0, discountPercent: 0 })).toBeNull();
    // One short form with the monthly "$15.00/mo": no spaces round the slash.
    expect(say(termShortPrice(15000, 12))).toBe('$150.00/yr');
    expect(say(termShortPrice(4275, 3))).toBe('$42.75/3 mo');
    expect(say(termShortPrice(1500, 1))).toBe('$15.00/mo');
  });
});

describe('the Plans term row', () => {
  const cards = [SMALL, BIG].map(planCard);
  it('is the union of terms on sale; one term is no row', () => {
    expect(termUnion(cards)).toEqual([1, 3, 12]);
    expect(termUnion([BIG].map(planCard))).toEqual([1]);
    expect(termUnion([])).toEqual([]);
  });
  it('shows the asked term while some plan sells it, else the shortest', () => {
    const u = termUnion(cards);
    expect(pickTerm(u, '12')).toBe(12);
    expect(pickTerm(u, '6')).toBe(1);
    expect(pickTerm(u, 'x')).toBe(1);
    expect(pickTerm(u, null)).toBe(1);
    expect(pickTerm(u, '012')).toBe(1);
    expect(pickTerm([3, 12], null)).toBe(3);
  });

});

describe('a plan card for the term shown', () => {
  it('its own term: the per-month figure, the saving with its offer, how it is billed', () => {
    const ct = cardTerm(planCard(SMALL), 12)!;
    expect(ct).toMatchObject({ fallback: false, only: false });
    expect(ct.term.effectiveCentsPerMonth).toBe(1250);
    const l = cardTermLines(ct);
    expect(say(l.offer)).toBe('2 months free');
    expect(say(l.save)).toBe('Save $30.00');
    expect(say(l.note)).toBe('$150.00 billed yearly');
  });
  it('monthly: no saving, paid monthly', () => {
    const l = cardTermLines(cardTerm(planCard(SMALL), 1)!);
    expect(l.offer).toBeNull();
    expect(l.save).toBeNull();
    expect(say(l.note)).toBe('Paid monthly from your wallet');
  });
  it('a plan without the term shown: its own shortest term; "only" said only when it sells that one term', () => {
    const big = cardTerm(planCard(BIG), 12)!;
    expect(big).toMatchObject({ fallback: true, only: true });
    expect(say(cardTermLines(big).note)).toBe('Monthly only');
    const only12 = cardTerm(planCard(ONLY12), 1)!;
    expect(only12.term.termMonths).toBe(12);
    expect(say(cardTermLines(only12).note)).toBe('Yearly only');
    // Sells 1, 3 and 12 but not 6: shows monthly, and says how monthly is billed (never "Monthly only").
    const small6 = cardTerm(planCard(SMALL), 6)!;
    expect(small6).toMatchObject({ fallback: true, only: false });
    expect(say(cardTermLines(small6).note)).toBe('Paid monthly from your wallet');
  });
  it('a plan with no term read has no card term', () => {
    expect(cardTerm({ terms: [] }, 12)).toBeNull();
  });
});

describe('the compare table price row', () => {
  it('follows the term shown, with how it is billed and its offer', () => {
    const c = priceCell(planCard(SMALL), 12);
    expect(c.kind).toBe('priced');
    if (c.kind !== 'priced') return;
    expect(say(c.word)).toBe('$12.50 / month');
    expect(c.notes.map(say)).toEqual(['$150.00 billed yearly', '2 months free']);
    expect(priceCell(planCard(SMALL), 1)).toEqual({ kind: 'word', word: { k: 'plans.cmp.price', v: { price: '$15' } } });
    const big = priceCell(planCard(BIG), 12);
    expect(big.kind === 'priced' && big.notes.map(say)).toEqual(['Monthly only']);
  });
  it('the lower section names the lowest per-month figure a plan is sold at', () => {
    expect(planPrices({ plans: [planCard(SMALL), planCard(BIG)] } as never)).toEqual([
      { plan: 'small', price: '$12.50' },
      { plan: 'big', price: '$30' },
    ]);
  });
});

describe('a subscription row', () => {
  const row = (s: RawSub) => subRows([s], [SMALL])[0]!;
  it('yearly: renews yearly with the renewal charge; the price is the renewal with its period', () => {
    const r = row(rawSub({ billing_term_months: 12 }));
    expect(say(r.dates)).toMatch(/^Renews yearly on .+ \(\$150\.00\)$/);
    expect(r.dates?.v?.date).toBeTruthy();
    expect(say(r.price)).toBe('$150.00/yr');
    expect(r.priceTag).toBeNull();
    expect(r.switchable).toEqual([1, 3, 12]);
  });
  it('a switch scheduled: says it, and tags the price', () => {
    const r = row(rawSub({ billing_term_months: 1, next_billing_term_months: 12 }));
    expect(say(r.dates)).toMatch(/^Switches to yearly billing \(\$150\.00\) on /);
    expect(r.priceTag).toBe('switching');
    expect(r.nextTermMonths).toBe(12);
  });
  it('a term no longer sold: renews monthly, tagged', () => {
    const r = row(rawSub({ billing_term_months: 12 }, [[1]]));
    expect(say(r.dates)).toMatch(/^Yearly billing ended — renews monthly \(\$15\.00\) on /);
    expect(r.priceTag).toBe('monthlyNext');
    expect(say(r.price)).toBe('$15.00/mo');
  });
  it('auto-renew off: no Switching or Monthly next tag (the row renews nothing)', () => {
    expect(row(rawSub({ billing_term_months: 1, next_billing_term_months: 12, auto_renew: false })).priceTag).toBeNull();
    expect(row(rawSub({ billing_term_months: 12, auto_renew: false }, [[1]])).priceTag).toBeNull();
  });
  it('auto-renew off: paid until, stops a day later, with its term', () => {
    expect(say(row(rawSub({ billing_term_months: 12, auto_renew: false })).dates)).toMatch(/^Yearly · paid until .+, then stops a day later$/);
  });
  it('a named term has its own whole sentence: quarterly too; another length keeps the count key', () => {
    expect(say(row(rawSub({ billing_term_months: 3 })).dates)).toMatch(/^Renews quarterly on /);
    expect(say(row(rawSub({ billing_term_months: 3, auto_renew: false })).dates)).toMatch(/^Quarterly · paid until .+, then stops a day later$/);
    expect(say(row(rawSub({ billing_term_months: 1, next_billing_term_months: 3 })).dates)).toMatch(/^Switches to quarterly billing /);
    const keys = [3, 12].map((m) => row(rawSub({ billing_term_months: m })).dates?.k);
    expect(keys).toEqual(['subs.renewsTermQuarterly', 'subs.renewsTermYearly']);
  });
  it('a live row whose renewal is unknown shows no price (a dash), never the monthly price', () => {
    const r = row(rawSub({ billing_term_months: 12, renewal: { bogus: true } }));
    expect(r.price).toBeNull();
  });
  it('an ended row (nothing renews) keeps the monthly price; it switches nothing', () => {
    const r = row(rawSub({ state: 'terminated', renewal: null }));
    expect(say(r.price)).toBe('$15.00/mo');
    expect(r.switchable).toEqual([]);
  });
  // A row that owes a payment comes back only through Pay now (one month at list, then monthly): its answer's long
  // renewal is never billed, so the Price shows the plan's monthly price. A paid hold (a free recovery) keeps its term.
  const HELD_AT = '2027-02-01T00:00:00.000Z';
  it('an unpaid hold on yearly billing shows the monthly price Pay now charges, never the yearly renewal', () => {
    const r = row(rawSub({ state: 'held', billing_term_months: 12, delete_at: HELD_AT }));
    expect(say(r.price)).toBe('$15.00/mo');
    expect(r.priceTag).toBeNull();
  });
  it('an overdue row on yearly billing shows the monthly price Pay now charges, never the yearly renewal', () => {
    const r = row(rawSub({ state: 'past_due', billing_term_months: 12 }));
    expect(say(r.price)).toBe('$15.00/mo');
  });
  it('an owing row without a plan price shows no price (a dash), never the renewal', () => {
    const r = row(rawSub({ state: 'past_due', billing_term_months: 12, plan: { title: 'Small', billing_terms: [view(1500, [12, 2])] } as RawSub['plan'], plan_id: 'gone' }));
    expect(r.price).toBeNull();
  });
  it('a paid hold (a free recovery that keeps its term) keeps the yearly renewal', () => {
    const r = row(rawSub({ state: 'held', billing_term_months: 12, delete_at: null }));
    expect(say(r.price)).toBe('$150.00/yr');
  });
  it('an active yearly row keeps the yearly renewal (control)', () => {
    expect(say(row(rawSub({ state: 'active', billing_term_months: 12 })).price)).toBe('$150.00/yr');
  });
  it('monthly is always a switch choice, even when the plan no longer sells it', () => {
    expect(switchableTerms({ planTerms: planCard(ONLY12).terms })).toEqual([1, 12]);
  });
});

describe('the checkout quote of a term', () => {
  const env = { generalCents: 50000, referralCents: 0, spendableCents: 50000, server: 'n12', termMonths: 12 };
  const buy12 = { action: 'purchase', plan_id: 'small', price_cents_per_month: 1500, ...view(1500, [12, 2]), paid_through: ISO, cap: null, available: true, region: { region: 'de-fra', country: 'DE', city: 'Frankfurt' } };
  it('a saving: the plan for the term at list, the saving (ok, with its offer), then what is charged', () => {
    const q = attemptQuote('buy', buy12, env);
    expect(q.lines.slice(0, 3)).toEqual([
      { label: 'buy.planForTerm', vars: { count: 12 }, cents: 18000 },
      { label: 'buy.savings', cents: 3000, tone: 'ok', note: { k: 'term.free', v: { count: 2 } } },
      { label: 'buy.chargeNow', cents: 15000, strong: true },
    ]);
    expect(q.blocked).toBeNull();
    // One name per term: yearly has its own whole key, never "every 12 months" beside "Yearly".
    expect(q.notes.map((w) => w.k)).toEqual(['co.newServer', 'buy.paidUntilEff', 'buy.thenTermYearly']);
    expect(say(q.notes[2]!)).toBe("Renews yearly from your wallet ($150.00 at today's rate).");
    // The per-month figure is a bare amount: its "/mo" is the key's own text in each language.
    expect(q.notes[1]!.v).toMatchObject({ eff: '$12.50' });
    expect(say(q.notes[1]!)).toMatch(/^Paid until .+ \(\$12\.50\/mo\)\.$/);
  });
  it('monthly: the plan and the charge, and the day it renews as the answer gives it', () => {
    const q = attemptQuote('buy', { ...buy12, ...view(1500, [1]) }, { ...env, termMonths: 1 });
    expect(q.lines.slice(0, 2)).toEqual([
      { label: 'co.plan', cents: 1500 },
      { label: 'buy.chargeNow', cents: 1500, strong: true },
    ]);
    expect(q.notes).toEqual([{ k: 'co.newServer' }, { k: 'co.renewsFromWallet', v: { date: day(buy12.paid_through), price: '$15.00' } }]);
    // No date in the answer: no date is made up.
    expect(attemptQuote('buy', { ...buy12, ...view(1500, [1]), paid_through: null }, { ...env, termMonths: 1 }).notes).toEqual([{ k: 'co.newServer' }]);
  });
  it('a price for another term than the one asked for, or none it can read, is blocked (Check again)', () => {
    expect(attemptQuote('buy', buy12, { ...env, termMonths: 3 }).blocked).toEqual({ k: 'term.mismatch', v: { count: 12 } });
    expect(attemptQuote('buy', { ...buy12, term_months: undefined }, env).blocked).toEqual({ k: 'term.unread' });
  });
  it('an upgrade keeps the term; one the new plan does not sell renews monthly (a warning, first)', () => {
    const up = { action: 'upgrade', subscription_id: 'sub1', plan_id: 'big', charge_cents: 2750, paid_through: ISO, term_months: 12, renewal_term_months: 1, renewal_charge_cents: 3000, falls_back_to_monthly: true };
    const q = attemptQuote('upgrade', up, { ...env, termMonths: null, subId: 'sub1' });
    expect(q.notes).toEqual([]);
    expect(q.warnings.map((w) => w.k)).toEqual(['up.fallbackMonthlyYearly', 'up.downtime', 'up.oneWay']);
    expect(q.warnings[0]!.v).toMatchObject({ count: 12 });
    // A switch scheduled (monthly now, yearly next): the term lost is the one the next renewal was to bill, not
    // the running period's (the API decides the fall back on next ?? current).
    const scheduled = attemptQuote('upgrade', { ...up, term_months: 1 }, { ...env, termMonths: null, subId: 'sub1', subRenewTermMonths: 12 });
    expect(scheduled.warnings[0]).toMatchObject({ k: 'up.fallbackMonthlyYearly', v: { count: 12 } });
    expect(say(scheduled.warnings[0]!)).toMatch(/^This plan doesn't offer yearly billing\./);
    const kept = attemptQuote('upgrade', { ...up, renewal_term_months: 12, renewal_charge_cents: 29700, falls_back_to_monthly: false }, { ...env, termMonths: null, subId: 'sub1' });
    expect(say(kept.notes[0]!)).toMatch(/^Pays the difference until .+\. Renews yearly from your wallet \(\$297\.00 at today's rate\)\.$/);
    // Quarterly has its own key too; any other length keeps the count key ("every 6 months").
    const q3 = attemptQuote('upgrade', { ...up, renewal_term_months: 3, renewal_charge_cents: 8550, falls_back_to_monthly: false }, { ...env, termMonths: null, subId: 'sub1' });
    expect(q3.notes[0]!.k).toBe('up.thenTermQuarterly');
    expect(say(q3.notes[0]!)).toMatch(/Renews quarterly from your wallet/);
    const q6 = attemptQuote('upgrade', { ...up, renewal_term_months: 6, renewal_charge_cents: 9000, falls_back_to_monthly: false }, { ...env, termMonths: null, subId: 'sub1' });
    expect(q6.notes[0]!).toMatchObject({ k: 'up.thenTerm', v: { count: 6 } });
    expect(say(q6.notes[0]!)).toMatch(/Renews every 6 months from your wallet/);
    const lost3 = attemptQuote('upgrade', { ...up, term_months: 3 }, { ...env, termMonths: null, subId: 'sub1' });
    expect(say(lost3.warnings[0]!)).toMatch(/^This plan doesn't offer quarterly billing\./);
    // Another subscription's answer reads no term: no term words on a guess.
    expect(attemptQuote('upgrade', up, { ...env, termMonths: null, subId: 'other' }).notes).toEqual([]);
  });
  it('a payment of a server on a longer term says it pays one month and renews monthly', () => {
    const pay = { action: 'pay', charge_cents: 1500 };
    expect(attemptQuote('pay', pay, { ...env, termMonths: null, subTermMonths: 12 }).notes).toEqual([{ k: 'subs.payMonthly', v: { count: 12 } }]);
    expect(attemptQuote('pay', pay, { ...env, termMonths: null, subTermMonths: 1 }).notes).toEqual([]);
  });
  it('a recovery (a payment that went through, resuming the server) keeps the term: no "pays one month" note', () => {
    const recovery = { action: 'pay', charge_cents: 0, recovery: true };
    expect(attemptQuote('pay', recovery, { ...env, termMonths: null, subTermMonths: 12 }).notes).toEqual([]);
  });
});

describe('a billing-term change is proved only by a read that shows it', () => {
  const read = (s: RawSub) => [[{ subs: [s], partial: null }]];
  it('scheduled: the next term is the one sent', () => {
    expect(billingTermProves({ id: 'a1b2c3d4e5f60718293a4b01', term_months: 12 }, read(rawSub({ billing_term_months: 1, next_billing_term_months: 12 })))).toBe('applied');
    expect(billingTermProves({ id: 'a1b2c3d4e5f60718293a4b01', term_months: 12 }, read(rawSub({ billing_term_months: 1 })))).toBeUndefined();
  });
  it('cleared: the running term was sent and nothing is scheduled', () => {
    expect(billingTermProves({ id: 'a1b2c3d4e5f60718293a4b01', term_months: 12 }, read(rawSub({ billing_term_months: 12 })))).toBe('applied');
    expect(billingTermProves({ id: 'a1b2c3d4e5f60718293a4b01', term_months: 12 }, read(rawSub({ billing_term_months: 12, next_billing_term_months: 1 })))).toBeUndefined();
  });
  it('another row, no read, or an unreadable term proves nothing', () => {
    expect(billingTermProves({ id: 'other', term_months: 12 }, read(rawSub({ billing_term_months: 12 })))).toBeUndefined();
    expect(billingTermProves({ id: 'a1b2c3d4e5f60718293a4b01', term_months: 12 }, [])).toBeUndefined();
    expect(billingTermProves({ id: 'a1b2c3d4e5f60718293a4b01', term_months: 'x' }, read(rawSub({ billing_term_months: 12 })))).toBeUndefined();
  });
});
