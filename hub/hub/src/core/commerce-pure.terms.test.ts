// Billing terms of paid plans: the boundary parsers (catalogue billing_terms, a subscription's term fields, and the buy,
// switch and upgrade quotes). The answers below are real API answers for a plan at 1500 cents a month selling 1 month,
// 3 months 5% off, 6 months 1 free, 12 months 2 free and 24 months 4 free + 10% off, and the subscription view's term
// fields. Each field read has a malformed row, each invariant a
// contradiction row, and a mutant check proves the table would notice a parser that skipped it.
import { describe, expect, it } from 'vitest';
import { parseBillingTerm, parseBuyQuote, parsePlanBillingTerms, parseSubTerms, parseSwitchQuote, parseUpgradeQuote, termMonths } from './commerce-pure';
import { commerceRules } from './index';

const SUB_ID = '6612aa0b0c0d0e0f10111213aaaaaaaa'.slice(0, 24);
const PLAN_ID = 'plan_small_v1';

/** The API's billing_terms entry for 1500 cents a month (priceTerm + billingTermView). */
const T = (term: number, free: number, off: number, charge: number) => ({
  term_months: term,
  billed_months: term - free,
  free_months: free,
  discount_percent: off,
  list_cents: 1500 * term,
  charge_cents: charge,
  savings_cents: 1500 * term - charge,
  effective_cents_per_month: Math.floor(charge / term),
});
const REAL_TERMS = [T(1, 0, 0, 1500), T(3, 0, 5, 4275), T(6, 1, 0, 7500), T(12, 2, 0, 15000), T(24, 4, 10, 27000)];

const BUY_12 = {
  action: 'purchase',
  plan_id: PLAN_ID,
  price_cents_per_month: 1500,
  ...T(12, 2, 0, 15000),
  paid_through: '2027-11-25T00:00:00.000Z',
  cap: null,
  available: true,
  region: { region: 'de-fra', country: 'DE', city: 'Frankfurt' },
};
const SWITCH_12 = {
  action: 'switch',
  subscription_id: SUB_ID,
  plan_id: PLAN_ID,
  charge_cents: 0,
  renewal_charge_cents: 15000,
  price_cents_per_month: 1500,
  ...(({ charge_cents: _c, ...rest }) => rest)(T(12, 2, 0, 15000)),
  paid_through: '2026-12-25T00:00:00.000Z',
  next_paid_through: '2027-12-25T00:00:00.000Z',
};
const UPGRADE_FALLBACK = {
  action: 'upgrade',
  subscription_id: SUB_ID,
  plan_id: 'plan_big_v1',
  charge_cents: 2750,
  paid_through: '2027-11-25T00:00:00.000Z',
  term_months: 12,
  renewal_term_months: 1,
  renewal_charge_cents: 3000,
  falls_back_to_monthly: true,
};
const SUB_YEARLY = {
  id: SUB_ID,
  plan_id: PLAN_ID,
  state: 'active',
  auto_renew: true,
  billing_term_months: 12,
  next_billing_term_months: null,
  paid_through: '2027-11-25T00:00:00.000Z',
  renewal: { ...T(12, 2, 0, 15000), falls_back_to_monthly: false },
  plan: { id: PLAN_ID, price_cents_per_month: 1500, billing_terms: REAL_TERMS },
};

describe('termMonths', () => {
  it('is a whole number of months from 1 to 60', () => {
    for (const ok of [1, 3, 12, 60]) expect(termMonths(ok)).toBe(true);
    for (const bad of [0, 61, -1, 1.5, '12', null, undefined, NaN, Infinity]) expect(termMonths(bad), String(bad)).toBe(false);
  });
});

describe('parsePlanBillingTerms (the catalogue)', () => {
  it('reads the real answer, shortest first, with the API figures untouched', () => {
    const got = parsePlanBillingTerms([...REAL_TERMS].reverse());
    expect(got.map((x) => x.termMonths)).toEqual([1, 3, 6, 12, 24]);
    expect(got[3]).toEqual({ termMonths: 12, billedMonths: 10, freeMonths: 2, discountPercent: 0, listCents: 18000, chargeCents: 15000, savingsCents: 3000, effectiveCentsPerMonth: 1250 });
    expect(got[1]).toMatchObject({ discountPercent: 5, chargeCents: 4275, savingsCents: 225, effectiveCentsPerMonth: 1425 });
    expect(commerceRules.parsePlanBillingTerms(REAL_TERMS)).toHaveLength(5);
  });

  it('anything but a list is no term at all; more entries than months exist is refused whole', () => {
    for (const bad of [null, undefined, {}, 'x', 12]) expect(parsePlanBillingTerms(bad)).toEqual([]);
    expect(parsePlanBillingTerms(Array.from({ length: 61 }, () => T(1, 0, 0, 1500)))).toEqual([]);
  });

  // One malformed row per field read: the entry is dropped, the others stay.
  const MALFORMED: Array<[string, Record<string, unknown>]> = [
    ['term_months missing', { term_months: undefined }],
    ['term_months 0', { term_months: 0 }],
    ['term_months 61', { term_months: 61 }],
    ['term_months a string', { term_months: '12' }],
    ['billed_months a float', { billed_months: 9.5 }],
    ['free_months negative', { free_months: -1 }],
    ['discount_percent missing', { discount_percent: undefined }],
    ['list_cents negative', { list_cents: -1 }],
    ['charge_cents a string', { charge_cents: '15000' }],
    ['savings_cents missing', { savings_cents: undefined }],
    ['effective_cents_per_month null', { effective_cents_per_month: null }],
  ];
  for (const [name, patch] of MALFORMED)
    it(`drops a malformed entry: ${name}`, () => {
      const got = parsePlanBillingTerms([T(1, 0, 0, 1500), { ...T(12, 2, 0, 15000), ...patch }]);
      expect(got.map((x) => x.termMonths)).toEqual([1]);
    });

  // One contradiction row per invariant.
  const CONTRA: Array<[string, Record<string, unknown>]> = [
    ['savings is not list - charge', { savings_cents: 2999 }],
    ['charge over list', { charge_cents: 18001, savings_cents: -1 }],
    ['free months take the whole term', { free_months: 12, billed_months: 0 }],
    ['billed is not term - free', { billed_months: 11 }],
    ['discount over 90%', { discount_percent: 91 }],
    ['per-month figure over the charge', { effective_cents_per_month: 15001 }],
  ];
  for (const [name, patch] of CONTRA)
    it(`drops a contradictory entry: ${name}`, () => {
      expect(parsePlanBillingTerms([{ ...T(12, 2, 0, 15000), ...patch }])).toEqual([]);
    });

  it('monthly carries no offer', () => {
    expect(parseBillingTerm({ ...T(1, 0, 0, 1500), discount_percent: 10 })).toBeNull();
  });

  it('two entries for one length drop both (no price on a guess); the rest stay', () => {
    const got = parsePlanBillingTerms([T(1, 0, 0, 1500), T(12, 2, 0, 15000), T(12, 0, 0, 18000)]);
    expect(got.map((x) => x.termMonths)).toEqual([1]);
  });

  it('mutant check: a parser that skips the savings invariant would let the contradiction through', () => {
    const lax = (r: Record<string, unknown>) => ({ ...r, savings_cents: (r.list_cents as number) - (r.charge_cents as number) });
    const contra = { ...T(12, 2, 0, 15000), savings_cents: 2999 };
    expect(parseBillingTerm(contra)).toBeNull();
    expect(parseBillingTerm(lax(contra))).not.toBeNull();
  });
});

describe('parseSubTerms (a subscription row)', () => {
  it('reads the real view: yearly, nothing scheduled, renewing yearly', () => {
    const got = parseSubTerms(SUB_YEARLY)!;
    expect(got.termMonths).toBe(12);
    expect(got.nextTermMonths).toBeNull();
    expect(got.renewal).toMatchObject({ termMonths: 12, chargeCents: 15000, fallsBackToMonthly: false });
    expect(got.planTerms.map((x) => x.termMonths)).toEqual([1, 3, 6, 12, 24]);
  });

  it('a switch scheduled: the renewal is the next term', () => {
    const got = parseSubTerms({ ...SUB_YEARLY, billing_term_months: 1, next_billing_term_months: 12 })!;
    expect(got).toMatchObject({ termMonths: 1, nextTermMonths: 12 });
    expect(got.renewal?.termMonths).toBe(12);
  });

  it('a term no longer sold falls back to one month at list', () => {
    const got = parseSubTerms({ ...SUB_YEARLY, renewal: { ...T(1, 0, 0, 1500), falls_back_to_monthly: true } })!;
    expect(got.renewal).toMatchObject({ termMonths: 1, fallsBackToMonthly: true });
  });

  it('nothing renews (an ended row): renewal null', () => {
    expect(parseSubTerms({ ...SUB_YEARLY, state: 'terminated', renewal: null })!.renewal).toBeNull();
  });

  it('an unreadable own term is no terms at all', () => {
    for (const bad of [undefined, null, 0, 61, '12']) expect(parseSubTerms({ ...SUB_YEARLY, billing_term_months: bad }), String(bad)).toBeNull();
    expect(parseSubTerms({ ...SUB_YEARLY, next_billing_term_months: 0 })).toBeNull();
    expect(parseSubTerms(null)).toBeNull();
  });

  // A renewal that contradicts what it should bill is unknown, never a guess.
  const CONTRA: Array<[string, Record<string, unknown>]> = [
    ['renews another term than the running one', { renewal: { ...T(6, 1, 0, 7500), falls_back_to_monthly: false } }],
    ['falls back while monthly is the term', { billing_term_months: 1, renewal: { ...T(1, 0, 0, 1500), falls_back_to_monthly: true } }],
    ['falls back to a longer term', { renewal: { ...T(12, 2, 0, 15000), falls_back_to_monthly: true } }],
    ['no fallback flag', { renewal: T(12, 2, 0, 15000) }],
    ['savings that do not add up', { renewal: { ...T(12, 2, 0, 15000), savings_cents: 1, falls_back_to_monthly: false } }],
  ];
  for (const [name, patch] of CONTRA)
    it(`renewal null when it contradicts: ${name}`, () => {
      expect(parseSubTerms({ ...SUB_YEARLY, ...patch })!.renewal).toBeNull();
    });
});

describe('parseBuyQuote', () => {
  it('reads the real 12-month quote', () => {
    expect(parseBuyQuote(BUY_12)).toEqual({
      termMonths: 12,
      billedMonths: 10,
      freeMonths: 2,
      discountPercent: 0,
      listCents: 18000,
      chargeCents: 15000,
      savingsCents: 3000,
      effectiveCentsPerMonth: 1250,
      paidThrough: '2027-11-25T00:00:00.000Z',
    });
  });
  it('refuses another action, a missing term field, a contradiction or a bad date', () => {
    expect(parseBuyQuote({ ...BUY_12, action: 'switch' })).toBeNull();
    expect(parseBuyQuote({ ...BUY_12, action: undefined })).toBeNull();
    expect(parseBuyQuote({ ...BUY_12, term_months: undefined })).toBeNull();
    expect(parseBuyQuote({ ...BUY_12, savings_cents: 0 })).toBeNull();
    expect(parseBuyQuote({ ...BUY_12, paid_through: 'soon' })).toBeNull();
    expect(parseBuyQuote({ ...BUY_12, paid_through: null })?.paidThrough).toBeNull();
  });
});

describe('parseSwitchQuote', () => {
  it('reads the real switch quote: nothing now, the renewal on the term', () => {
    expect(parseSwitchQuote(SWITCH_12, SUB_ID)).toMatchObject({ termMonths: 12, chargeCents: 15000, savingsCents: 3000, subscriptionId: SUB_ID, nextPaidThrough: '2027-12-25T00:00:00.000Z' });
  });
  it('refuses a charge now, another subscription, a renewal that does not add up, a bad date', () => {
    expect(parseSwitchQuote({ ...SWITCH_12, charge_cents: 1 }, SUB_ID)).toBeNull();
    expect(parseSwitchQuote(SWITCH_12, 'another')).toBeNull();
    expect(parseSwitchQuote({ ...SWITCH_12, renewal_charge_cents: 15001 }, SUB_ID)).toBeNull();
    expect(parseSwitchQuote({ ...SWITCH_12, next_paid_through: 'x' }, SUB_ID)).toBeNull();
    expect(parseSwitchQuote({ ...SWITCH_12, action: 'purchase' }, SUB_ID)).toBeNull();
    expect(parseSwitchQuote({ ...SWITCH_12, paid_through: null, next_paid_through: null }, SUB_ID)).toMatchObject({ paidThrough: null, nextPaidThrough: null });
  });
});

describe('parseUpgradeQuote', () => {
  it('reads the real fallback answer and the kept-term one', () => {
    expect(parseUpgradeQuote(UPGRADE_FALLBACK, SUB_ID)).toEqual({ termMonths: 12, renewalTermMonths: 1, renewalChargeCents: 3000, fallsBackToMonthly: true });
    expect(parseUpgradeQuote({ ...UPGRADE_FALLBACK, renewal_term_months: 12, renewal_charge_cents: 29700, falls_back_to_monthly: false }, SUB_ID)).toMatchObject({ renewalTermMonths: 12 });
  });
  it('refuses a fallback that renews a longer term, another subscription, missing fields', () => {
    expect(parseUpgradeQuote({ ...UPGRADE_FALLBACK, renewal_term_months: 12 }, SUB_ID)).toBeNull();
    expect(parseUpgradeQuote(UPGRADE_FALLBACK, 'another')).toBeNull();
    expect(parseUpgradeQuote({ ...UPGRADE_FALLBACK, falls_back_to_monthly: 'yes' }, SUB_ID)).toBeNull();
    expect(parseUpgradeQuote({ ...UPGRADE_FALLBACK, renewal_charge_cents: -1 }, SUB_ID)).toBeNull();
    expect(parseUpgradeQuote({ ...UPGRADE_FALLBACK, action: 'pay' }, SUB_ID)).toBeNull();
  });
});

describe('centsText', () => {
  it('formats whole cents; anything else is a dash', () => {
    expect(commerceRules.centsText(15000)).toBe('$150.00');
    expect(commerceRules.centsText(123456705)).toBe('$1,234,567.05');
    expect(commerceRules.centsText(0)).toBe('$0.00');
    for (const bad of [-1, 1.5, '100', null]) expect(commerceRules.centsText(bad), String(bad)).toBe('—');
  });
});
