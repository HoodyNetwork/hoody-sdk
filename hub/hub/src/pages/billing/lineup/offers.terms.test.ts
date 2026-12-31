// Vitest: what the switch Monthly | 6 months | Yearly makes of a plan's and a machine's price, by their own terms only.
import { describe, expect, it } from 'vitest';
import type { commerceRules } from '@core';
import type { PlanCard } from '../logic';
import { cardTerm } from '../logic';
import { listings } from '../servers/fixtures';
import type { Listing } from '../servers/logic';
import { cheapest, daysOf, machineOffer, planOffer } from './offers.pure';

const term = (termMonths: number, chargeCents: number, off = 0): commerceRules.BillingTerm => ({
  termMonths, billedMonths: termMonths, freeMonths: 0, discountPercent: off, listCents: termMonths * 1000, chargeCents,
  savingsCents: termMonths * 1000 - chargeCents, effectiveCentsPerMonth: Math.round(chargeCents / termMonths),
});
const plus: PlanCard = {
  id: 'p', family: 'f', title: 'Plus', label: '', tier: 'plus', mult: 2, priceCents: 1000, computers: 12, desc: '', features: [], holdDays: null, rows: [],
  terms: [term(1, 1000), term(6, 5700, 5), term(12, 10800, 10)],
};
const monthly: PlanCard = { ...plus, terms: [term(1, 1000)] };
const offer = (c: PlanCard, months: number | null) => planOffer(c, null, cardTerm(c, months)?.term ?? null, true, months);

type Terms = Listing['terms'];
const cost = (days: number, cents: number, fee = 0): Terms[number] => ({ ...listings[0]!.terms[0]!, days, priceCents: cents, feeCents: fee, totalCents: cents + fee, sale: undefined } as Terms[number]);
const machine = (id: string, terms: Terms, over: Partial<Listing> = {}): Listing => ({ ...listings[0]!, id, terms, ...over });

describe('a plan', () => {
  it('shows a month of the term chosen, and what is charged for it', () => {
    expect(offer(plus, 12)).toMatchObject({ monthCents: 900, firstCents: 10800, months: 12, notFor: null });
    expect(offer(plus, 6)).toMatchObject({ monthCents: 950, firstCents: 5700, months: 6, notFor: null });
    expect(offer(plus, 1)).toMatchObject({ monthCents: 1000, firstCents: 1000, months: 1, notFor: null });
  });
  it('keeps its own term and says so where it does not sell the one chosen', () => {
    expect(offer(monthly, 12)).toMatchObject({ monthCents: 1000, firstCents: 1000, months: 1, notFor: 12 });
  });
  it('says nothing of a term where there is no switch', () => {
    expect(offer(monthly, null)).toMatchObject({ monthCents: 1000, notFor: null });
  });
});

describe('a machine', () => {
  const year = machine('year', [cost(30, 6900), cost(365, 69000, 4900)]);
  const month = machine('month', [cost(30, 3900)]);
  it('is rented by the day: 30, 180 and 365 for the three choices', () => {
    expect([1, 6, 12, 24, null].map(daysOf)).toEqual([30, 180, 365, null, null]);
  });
  it('shows a month of its own year, the setup fee only in what is paid today', () => {
    expect(machineOffer(year, 365)).toMatchObject({ monthCents: Math.round((69000 * 30) / 365), firstCents: 73900, firstDays: 365, setupCents: 4900, notFor: null });
    expect(machineOffer(year, 30)).toMatchObject({ monthCents: 6900, firstDays: 30, notFor: null });
  });
  it('keeps its 30-day price and says so where it has no year', () => {
    expect(machineOffer(month, 365)).toMatchObject({ monthCents: 3900, firstDays: 30, notFor: 12 });
    expect(machineOffer(year, 180)).toMatchObject({ monthCents: 6900, firstDays: 30, notFor: 6 });
  });
  it('the card starts from the cheapest of all: a longer term never makes its "from" rise', () => {
    expect(cheapest([month, year].map((l) => machineOffer(l, 365)))?.listing?.id).toBe('month');
    expect(cheapest([month, year].map((l) => machineOffer(l, 30)))?.listing?.id).toBe('month');
    expect(cheapest([month].map((l) => machineOffer(l, 365)))?.listing?.id).toBe('month');
  });
});
