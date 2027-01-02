// What an upgrade costs, for the comparison: the quote's price, or the list's where the list can know it, and never a guess;
// yearly for who pays by the year; two versions of a plan are the same only when every figure an upgrade may raise is.
import { describe, expect, it } from 'vitest';
import type { CheckoutQuote } from '../checkout-logic';
import type { BillingTerm, RawPlan, RawSub } from '../types';
import { listedPrice, sameFigures, upgradeCosts, upgradeMonth } from './upgrade.pure';

const entry = (termMonths: number, month: number, freeMonths = 0): BillingTerm => {
  const chargeCents = month * (termMonths - freeMonths);
  return { termMonths, billedMonths: termMonths - freeMonths, freeMonths, discountPercent: 0, listCents: month * termMonths, chargeCents, savingsCents: month * freeMonths, effectiveCentsPerMonth: Math.floor(chargeCents / termMonths) };
};
const plan = (id: string, month: number, sale?: { month: number; code: string | null }): RawPlan => ({
  id, family_id: `fam-${id}`, price_cents_per_month: sale?.month ?? month, hold_days: 7, resources: { ram_gb: 16 }, terms: [entry(1, sale?.month ?? month), entry(12, sale?.month ?? month, 2)],
  sale: sale ? { percentOff: 10, listCentsPerMonth: month, listTerms: [entry(1, month), entry(12, month, 2)], code: sale.code } : null,
});
const PLANS = [plan('plus', 1000), plan('pro', 2500)];
const MEMBER = [plan('plus', 1000, { month: 900, code: null }), plan('pro', 2500, { month: 2250, code: null })];
const CODED = [plan('plus', 1000, { month: 700, code: 'A-CODE' }), plan('pro', 2500, { month: 1750, code: 'A-CODE' })];
const sub = (pays: number, termMonths = 1, over: Partial<RawSub> = {}): RawSub => ({
  id: 's', state: 'active', plan_id: 'plus', plan: { family_id: 'fam-plus', price_cents_per_month: pays, resources: { ram_gb: 6 } },
  terms: { termMonths, nextTermMonths: null, renewal: null, planTerms: [entry(1, pays), entry(12, pays, 2)] }, ...over,
});
const quote = (over: Partial<CheckoutQuote> = {}): CheckoutQuote => ({ chargeCents: 1, lines: [], balanceCents: null, notes: [], blocked: null, warnings: [], ...over });
const toPro = (price: number) => ({ toPlan: { id: 'pro-v9', price_cents_per_month: price, resources: {} } });

describe('listedPrice: what the plan list tells of an upgrade', () => {
  it.each([
    ['nobody has a discount: the price', 1000, PLANS, 2500],
    ['the permanent discount counts on an upgrade too', 1000, MEMBER, 2250],
    ['also for a server bought with it', 900, MEMBER, 2250],
    ['a code does not, and may hide the permanent discount', 1000, CODED, null],
    ['a server bought in a sale may keep that sale', 600, PLANS, null],
    ['the same beside the permanent discount', 600, MEMBER, null],
  ])('%s', (_, pays, plans, month) => {
    expect(listedPrice(sub(pays), plans[1]!, plans)?.month ?? null).toBe(month);
  });
  it('signed in with an access key, a reduced price may be a code’s: nothing, and the normal price stays known', () => {
    const byKey = (plans: RawPlan[]) => plans.map((p) => ({ ...p, saleUnclear: true }));
    expect(listedPrice(sub(1000), byKey(MEMBER)[1]!, byKey(MEMBER))).toBeNull();
    expect(listedPrice(sub(1000), byKey(PLANS)[1]!, byKey(PLANS))?.month).toBe(2500);
  });
  it('its own plan left the list, so nobody can tell whether it was bought in a sale: nothing', () => {
    expect(listedPrice(sub(1000), PLANS[1]!, [PLANS[1]!])).toBeNull();
  });
  it('what the server pays is not known: nothing', () => {
    expect(listedPrice({ id: 's', state: 'active', plan_id: 'plus' }, PLANS[1]!, PLANS)).toBeNull();
  });
});

describe('upgradeCosts', () => {
  const [, PRO] = PLANS as [RawPlan, RawPlan];

  it('the quote’s price, whatever the list says; without one, or from an older API, only what the list can know', () => {
    expect(upgradeCosts(sub(600), CODED[1]!, quote(toPro(1500)), CODED).to).toEqual({ month: 1500, terms: [] });
    expect(upgradeCosts(sub(1000), PRO, quote(), PLANS).to?.month).toBe(2500);
    expect(upgradeCosts(sub(1000), PRO, null, PLANS).to?.month).toBe(2500);
    expect(upgradeCosts(sub(600), CODED[1]!, null, CODED)).toMatchObject({ now: { month: 600 }, to: null, term: null });
    expect(upgradeCosts(sub(600), CODED[1]!, quote(), CODED).to).toBeNull();
  });

  it('the one figure of a window: a month at the term the server pays at, or none', () => {
    expect(upgradeMonth(sub(1000), PRO, null, PLANS)).toBe(2500);
    expect(upgradeMonth(sub(1000, 12), PRO, null, PLANS)).toBe(2083);
    expect(upgradeMonth(sub(1000), MEMBER[1]!, null, MEMBER)).toBe(2250);
    expect(upgradeMonth(sub(1000), CODED[1]!, null, CODED)).toBeNull();
    expect(upgradeMonth(sub(600, 12), PRO, quote({ ...toPro(1500), renews: { termMonths: 12, chargeCents: 16200 } }), PLANS)).toBe(1350);
  });

  it('by the year for who pays by the year: both plans at that term, at what the next renewal charges', () => {
    const listed = upgradeCosts(sub(1000, 12), PRO, quote({ ...toPro(2500), renews: { termMonths: 12, chargeCents: 25000 } }), PLANS);
    expect(listed.term).toBe(12);
    expect(listed.now?.terms.find((x) => x.termMonths === 12)?.chargeCents).toBe(10000);
    expect(listed.to?.terms).toEqual([entry(12, 2500, 2)]);
    const own = upgradeCosts(sub(600, 12), PRO, quote({ ...toPro(1500), renews: { termMonths: 12, chargeCents: 16200 } }), PLANS);
    expect(own.to?.terms).toMatchObject([{ termMonths: 12, chargeCents: 16200, savingsCents: 1800, effectiveCentsPerMonth: 1350 }]);
  });

  it('by the month again where the new plan does not sell the term, and at the term chosen for the next renewal', () => {
    expect(upgradeCosts(sub(1000, 12), PRO, quote({ ...toPro(2500), renews: { termMonths: 1, chargeCents: 2500 } }), PLANS).term).toBeNull();
    expect(upgradeCosts(sub(1000, 1, { terms: { termMonths: 1, nextTermMonths: 12, renewal: null, planTerms: [] } }), PRO, null, PLANS).term).toBe(12);
  });

  it('what the server has now stands at the term it renews at, also where the other plan does not sell that term', () => {
    const back = upgradeCosts(sub(1000, 12), PRO, quote({ ...toPro(2500), renews: { termMonths: 1, chargeCents: 2500 } }), PLANS);
    expect(back).toEqual({ now: { month: 1000, terms: [entry(12, 1000, 2)] }, to: { month: 2500, terms: [] }, term: null });
    const planTerms = [entry(1, 1000), entry(12, 1000, 2)];
    const ahead = upgradeCosts(sub(1000, 12, { terms: { termMonths: 12, nextTermMonths: 1, renewal: null, planTerms } }), PRO, null, PLANS);
    expect(ahead).toEqual({ now: { month: 1000, terms: [] }, to: { month: 2500, terms: [] }, term: null });
  });

  it('plans sold only by the year cost a server paid by the month their price a month: no yearly price stands in its place', () => {
    const yearly = PLANS.map((p) => ({ ...p, terms: p.terms!.filter((x) => x.termMonths === 12) }));
    const monthly = sub(1000, 1, { terms: { termMonths: 1, nextTermMonths: null, renewal: null, planTerms: yearly[0]!.terms } });
    const none = { now: { month: 1000, terms: [] }, to: { month: 2500, terms: [] }, term: null };
    expect(upgradeCosts(monthly, yearly[1]!, null, yearly)).toEqual(none);
    expect(upgradeCosts(monthly, yearly[1]!, quote({ ...toPro(2500), renews: { termMonths: 1, chargeCents: 2500 } }), yearly)).toEqual(none);
    expect(upgradeMonth(sub(1000), yearly[1]!, null, yearly)).toBe(2500);
  });
});

describe('sameFigures', () => {
  const plus = { resources: { ram_gb: 6, disk_limit_gb: 75 }, max_proxy_aliases: 25, max_bot_urls: 25, ai_tier: 'plus' };
  it('the order of the figures does not matter, and one that a version leaves out is no difference', () => {
    expect(sameFigures(plus, { ...plus, resources: { disk_limit_gb: 75, ram_gb: 6 } })).toBe(true);
    expect(sameFigures(plus, { resources: plus.resources, max_bot_urls: 25 })).toBe(true);
  });
  it.each([
    ['the addresses', { max_proxy_aliases: 10 }],
    ['the AI', { ai_tier: 'free' }],
    ['the bot links', { max_bot_urls: 10 }],
    ['a resource', { resources: { ram_gb: 4, disk_limit_gb: 75 } }],
    ['a resource only one has', { resources: { ram_gb: 6 } }],
  ])('an older version that differs in %s is another plan', (_, old) => {
    expect(sameFigures({ ...plus, ...old }, plus)).toBe(false);
  });
});
