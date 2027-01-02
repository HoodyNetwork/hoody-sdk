// Discount codes, the pure rules: what is read from the API's answer, which plan a checkout shows, and what is said.
import { describe, expect, it } from 'vitest';
import { commerceRules } from '@core';
import { withPlanTerms } from './data';
import { atListPrice, codeTyped, planNow, saleSaid } from './logic';
import type { RawPlan } from './types';

const term = (months: number, charge: number, list: number) => ({
  term_months: months, billed_months: months, free_months: 0, discount_percent: Math.round((100 * (list - charge)) / list), list_cents: list,
  charge_cents: charge, savings_cents: list - charge, effective_cents_per_month: Math.floor(charge / months),
});
const CODE = 'YE30-7KQ4-M9XR';
const SALE = { percent_off: 30, list_price_cents_per_month: 1000, list_billing_terms: [term(1, 1000, 1000), term(6, 5700, 6000)], code: CODE as string | null };
const raw = (over: Record<string, unknown> = {}) => ({ id: 'plus-s', family_id: 'plus', hold_days: 7, price_cents_per_month: 700, text: { title: 'Plus' }, billing_terms: [term(1, 700, 700), term(6, 3990, 4200)], sale: SALE, ...over });
const plan = (over: Record<string, unknown> = {}) => withPlanTerms(raw(over)) as RawPlan;
const normal = (over: Record<string, unknown> = {}) => plan({ id: 'plus-n', price_cents_per_month: 1000, billing_terms: SALE.list_billing_terms, sale: null, ...over });

describe('reading the answer', () => {
  it('a plan of an API without codes has no sale field at all; a plan without a discount has it empty', () => {
    const { sale: _s, ...old } = raw();
    expect('sale' in (withPlanTerms(old) as object)).toBe(false);
    expect(normal().sale).toBeNull();
  });
  it('a sale that does not add up is no sale: the card then shows the plain price', () => {
    expect(plan().sale).toMatchObject({ percentOff: 30, listCentsPerMonth: 1000, code: CODE });
    for (const bad of [{ percent_off: 0 }, { percent_off: '30' }, { list_price_cents_per_month: 700 }, { list_price_cents_per_month: null }, { code: 7 }, { code: undefined }]) {
      expect(plan({ sale: { ...SALE, ...bad } }).sale, JSON.stringify(bad)).toBeNull();
    }
  });
  it('codes: null without the list, malformed entries dropped, a time only on a used code', () => {
    expect(commerceRules.parsePlanCodes(undefined)).toBeNull();
    expect(commerceRules.parsePlanCodes([{ code: CODE, state: 'used', used_at: '2026-12-29T10:00:00Z' }, { code: CODE, state: 'usable', used_at: '2026-12-29T10:00:00Z' }, { code: CODE, state: 'new' }, { state: 'used' }, null])).toEqual([
      { code: CODE, state: 'used', usedAt: '2026-12-29T10:00:00Z' }, { code: CODE, state: 'usable', usedAt: null },
    ]);
  });
});

describe('the plan a checkout shows while the list changes under it', () => {
  it('gives way to the version that took its place because of a code, and stays with it', () => {
    expect(planNow(plan(), null, [normal()], false)?.id).toBe('plus-n');
    expect(planNow(normal(), null, [plan()], false)?.id).toBe('plus-s');
    expect(planNow(normal(), null, [normal()], false)?.id).toBe('plus-n');
  });
  it('stays with the plan that was bought once the request is out', () => {
    expect(planNow(plan(), null, [normal()], true)?.id).toBe('plus-s');
    expect(planNow(plan(), normal(), [normal()], true)?.id).toBe('plus-s');
  });
  it('any other plan that left the list is gone, and so is one with no single successor', () => {
    expect(planNow(normal(), null, [normal({ id: 'plus-2' })], false)).toBeNull();
    expect(planNow(plan(), null, [normal(), normal({ id: 'plus-2' })], false)).toBeNull();
    expect(planNow(plan(), null, [normal({ family_id: 'pro' })], false)).toBeNull();
  });
});

describe('what is said', () => {
  it("both figures are the list's own, per month or per term; nothing without a code or without that term", () => {
    expect(saleSaid(plan(), 1)).toEqual({ code: CODE, price: '$7.00', list: '$10.00', months: 1, month: '$7.00', monthList: '$10.00' });
    expect(saleSaid(plan(), 6)).toEqual({ code: CODE, price: '$39.90', list: '$57.00', months: 6, month: '$7.00', monthList: '$10.00' });
    expect(saleSaid(plan(), 12)).toBeNull();
    expect(saleSaid(plan({ sale: { ...SALE, code: null } }), 1)).toBeNull();
    expect(saleSaid(normal(), 1)).toBeNull();
  });
  it('for an upgrade a plan stands at its normal price, or at that of the permanent discount', () => {
    expect(atListPrice(plan({ sale: { ...SALE, code: null } })).price_cents_per_month).toBe(700);
    expect(atListPrice(plan())).toMatchObject({ price_cents_per_month: 1000, sale: null });
    expect(atListPrice(normal())).toEqual(normal());
  });
  it('an access key is not told whether a code makes the reduced price: for an upgrade the normal one stands', () => {
    const byKey = withPlanTerms(raw({ sale: { ...SALE, code: null } }), true) as RawPlan;
    expect(byKey.price_cents_per_month).toBe(700);
    expect(atListPrice(byKey)).toMatchObject({ price_cents_per_month: 1000, sale: null });
  });
  it('a typed code matches in any case and with or without its dashes', () => {
    const codes = [{ code: CODE, state: 'usable' as const, usedAt: null }];
    for (const typed of [CODE, 'ye30-7kq4-m9xr', ' YE30 7KQ4 M9XR ', 'ye307kq4m9xr']) expect(codeTyped(codes, typed)?.code).toBe(CODE);
    for (const typed of ['', ' - ', 'YE30', `${CODE}2`]) expect(codeTyped(codes, typed)).toBeNull();
  });
});
