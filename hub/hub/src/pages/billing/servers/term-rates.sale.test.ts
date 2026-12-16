// A listing on sale: the cut is on the first payment only (renewals cost the row's list price), so the order's term
// list shows no price per month and no saving for it, on a stock row (the tier's list_price) and on a pre-order row
// (list_pricing_rules) alike. A listing with no sale keeps its rates.
import { describe, expect, it } from 'vitest';
import { listingOf } from './data';
import { termRates } from './logic';

const stock = (tiers: Record<string, Record<string, unknown>>) => ({ id: '64b0c0ffee0000000000c001', name: 'Helsinki XL', country: 'FI', city: 'Helsinki', pricing: { price_tiers: tiers } });
const offer = (extra: Record<string, unknown>) => ({ id: 'o9', name: 'Offer', country: 'DE', city: 'Frankfurt', cpu_model: 'AMD EPYC 7443P', cpu_cores: 24, ram_gb: 256, pricing_rules: { '30': 8000, '90': 21600 }, hold_rules: { '30': 5, '90': 5 }, setup_fee_cents: 500, ...extra });

describe('termRates on a listing on sale', () => {
  it('a term the row marks as cut by a sale gives the whole listing no rate', () => {
    const term = (days: number, priceCents: number, sale?: boolean) => ({ days, priceCents, feeCents: null, totalCents: priceCents, ...(sale ? { sale } : {}) });
    expect(termRates([term(30, 8000, true), term(90, 21600, true)]).size).toBe(0);
    // One cut term is enough: its rate and every saving measured against it would not hold after the first term.
    expect(termRates([term(30, 8000, true), term(90, 27000)]).size).toBe(0);
    expect(termRates([term(30, 10000), term(90, 27000)]).get(90)).toEqual({ days: 90, perMonthCents: 9000, savePercent: 10 });
  });

  it('a stock row whose tier names a list price: the term is on sale, and the listing has no rates', () => {
    const l = listingOf('stock', stock({ '30': { price: '80.00', list_price: '100.00', hold_days: 5, total_first_payment: '105.00' }, '90': { price: '216.00', list_price: '270.00', hold_days: 5, total_first_payment: '241.00' } }), 0);
    expect(l.terms.map((x) => [x.days, x.totalCents, x.sale])).toEqual([[30, 10500, true], [90, 24100, true]]);
    expect(termRates(l.terms).size).toBe(0);
  });

  it('a stock row with no list price keeps its rates', () => {
    const l = listingOf('stock', stock({ '30': { price: '100.00', hold_days: 5, total_first_payment: '125.00' }, '90': { price: '270.00', hold_days: 5, total_first_payment: '295.00' } }), 0);
    expect(l.terms.every((x) => x.sale === undefined)).toBe(true);
    expect(termRates(l.terms).get(30)?.perMonthCents).toBe(10000);
    expect(termRates(l.terms).get(90)).toEqual({ days: 90, perMonthCents: 9000, savePercent: 10 });
  });

  it('a pre-order row: list_pricing_rules while a sale runs, null otherwise', () => {
    const sale = listingOf('offer', offer({ list_pricing_rules: { '30': 10000, '90': 27000 } }), 0);
    expect(sale.terms.length).toBe(2);
    expect(sale.terms.every((x) => x.sale === true)).toBe(true);
    expect(termRates(sale.terms).size).toBe(0);
    const plain = listingOf('offer', offer({ list_pricing_rules: null }), 0);
    expect(plain.terms.length).toBe(2);
    expect(plain.terms.every((x) => x.sale === undefined)).toBe(true);
    expect(termRates(plain.terms).size).toBe(2);
  });
});
