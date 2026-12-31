// The bare-metal order's term list: each term shows its price per month (rental / days x 30) and, when it costs at
// least 1% less per day than the listing's shortest term, the saving (whole percent, rounded down). The API sends no
// discount for a bare-metal term, only each term's price, so both are worked out here (logic.ts termRates).
import { describe, expect, it } from 'vitest';
import { makeT } from '@kit/strings';
import { MONTH_DAYS, money, termRates } from './logic';
import strings from './strings.en.json';

const t = makeT(strings);
const term = (days: number, priceCents: number | null, feeCents: number | null = null, totalCents = (priceCents ?? 0) + (feeCents ?? 0)) => ({ days, priceCents, feeCents, totalCents });
const words = (cents: number, pct: number | null) => [t('term.perMonth', { amount: money(cents) }), pct === null ? null : t('term.saving', { percent: pct })];

describe('termRates', () => {
  it('a month is 30 days', () => expect(MONTH_DAYS).toBe(30));

  it('30, 180 and 365 days: the shortest saves nothing; the longer ones save their floored percent', () => {
    const r = termRates([term(365, 107892), term(30, 9990), term(180, 56943)]);
    expect(r.get(30)).toEqual({ days: 30, perMonthCents: 9990, savePercent: null });
    // 56943 / 180 x 30 = 9490.5, rounded half up; 1 - 3.1635 / 3.33 = exactly 5%.
    expect(r.get(180)).toEqual({ days: 180, perMonthCents: 9491, savePercent: 5 });
    // 107892 / 365 x 30 = 8867.8. The saving is hoody.com's: against twelve payments of 30 days, 1 - 107892 / 119880 = exactly 10%.
    expect(r.get(365)).toEqual({ days: 365, perMonthCents: 8868, savePercent: 10 });
    expect(words(9491, 5)).toEqual(['$94.91 / month', 'Save 5%']);
  });

  it('a year is counted as twelve times 30 days for the percent alone: its price per month stays', () => {
    // hoody.com's price list: $69.90 for 30 days, $398.43 for 180, $754.92 for 365.
    const r = termRates([term(30, 6990), term(180, 39843), term(365, 75492)]);
    expect([r.get(180)?.savePercent, r.get(365)?.savePercent]).toEqual([5, 10]);
    expect(r.get(365)?.perMonthCents).toBe(6205); // 75492 / 365 x 30 = 6204.8
    // Two years are twenty-four; 366 days are not a year.
    expect(termRates([term(30, 1000), term(730, 21600)]).get(730)?.savePercent).toBe(10);
    expect(termRates([term(30, 1000), term(366, 10980)]).get(366)?.savePercent).toBe(10);
  });

  it('no discount: the same daily rate everywhere shows no saving', () => {
    const r = termRates([term(30, 3000), term(90, 9000), term(365, 36500)]);
    expect([...r.values()].map((x) => [x.perMonthCents, x.savePercent])).toEqual([[3000, null], [3000, null], [3000, null]]);
  });

  it('a longer term that costs more per day saves nothing; under 1% is not shown', () => {
    const r = termRates([term(30, 3000), term(90, 9300), term(180, 17950)]);
    expect(r.get(90)?.savePercent).toBeNull();
    // 1 - 17950 / 18000 = 0.28%.
    expect(r.get(180)?.savePercent).toBeNull();
    // Exactly 1% shows.
    expect(termRates([term(30, 10000), term(60, 19800)]).get(60)?.savePercent).toBe(1);
    // 0.99...% does not.
    expect(termRates([term(30, 10000), term(60, 19801)]).get(60)?.savePercent).toBeNull();
  });

  it('odd day counts: a 7-day shortest term, 45 and 100 days', () => {
    const r = termRates([term(7, 2799), term(45, 16500), term(100, 33333)]);
    // 2799 / 7 x 30 = 11995.7, which rounds to 11996.
    expect(r.get(7)).toEqual({ days: 7, perMonthCents: 11996, savePercent: null });
    // 16500 / 45 x 30 = 11000; 1 - 366.67 / 399.86 = 8.3%.
    expect(r.get(45)).toEqual({ days: 45, perMonthCents: 11000, savePercent: 8 });
    // 33333 / 100 x 30 = 9999.9, which rounds to 10000; 1 - 333.33 / 399.86 = 16.6%.
    expect(r.get(100)).toEqual({ days: 100, perMonthCents: 10000, savePercent: 16 });
    expect(words(10000, 16)).toEqual(['$100 / month', 'Save 16%']);
  });

  it('rounding: half a cent rounds up, less rounds down, and a percent is never rounded up', () => {
    expect(termRates([term(60, 101)]).get(60)?.perMonthCents).toBe(51); // 50.5
    expect(termRates([term(90, 151)]).get(90)?.perMonthCents).toBe(50); // 50.33
    // 1 - (19.99 / 60) / (10 / 30) = 0.05%: 0, not shown; 1 - 1799 / 2000 = 10.05%: 10.
    expect(termRates([term(30, 1000), term(60, 1999)]).get(60)?.savePercent).toBeNull();
    expect(termRates([term(30, 1000), term(60, 1799)]).get(60)?.savePercent).toBe(10);
    // 99.9% off floors to 99.
    expect(termRates([term(30, 100000), term(60, 199)]).get(60)?.savePercent).toBe(99);
  });

  it('currency: the per-month amount is the Hub\'s money (US dollars, whole dollars drop the cents)', () => {
    const r = termRates([term(30, 6900), term(90, 18900), term(365, 69000)]);
    expect([30, 90, 365].map((d) => money(r.get(d)!.perMonthCents))).toEqual(['$69', '$63', '$56.71']);
    expect(termRates([term(30, 123456789)]).get(30)?.perMonthCents).toBe(123456789);
    expect(money(123456789)).toBe('$1,234,567.89');
  });

  it('the setup fee is not part of a month: the rate is the rental', () => {
    // 30 days $149 + $29 setup, 90 days $419: $149 vs $139.67 a month, 6% (not 21% against the first payment).
    const r = termRates([term(30, 14900, 2900), term(90, 41900)]);
    expect(r.get(30)).toEqual({ days: 30, perMonthCents: 14900, savePercent: null });
    expect(r.get(90)).toEqual({ days: 90, perMonthCents: 13967, savePercent: 6 });
  });

  it('a term whose rental is not known: every term falls back to its first payment, never a mix', () => {
    const r = termRates([term(30, null, null, 10000), term(90, 27000)]);
    expect(r.get(30)?.perMonthCents).toBe(10000);
    expect(r.get(90)).toEqual({ days: 90, perMonthCents: 9000, savePercent: 10 });
    // The 30-day rental is known ($80 + $20 fee) but the 90-day's is not: both use the first payment.
    const mixed = termRates([term(30, 8000, 2000), term(90, null, null, 27000)]);
    expect(mixed.get(30)?.perMonthCents).toBe(10000);
    expect(mixed.get(90)?.savePercent).toBe(10);
  });

  it('nothing to price: no terms, a zero or broken amount, a day count that is not a whole positive number', () => {
    expect(termRates([]).size).toBe(0);
    expect(termRates([term(30, null, null, 0)]).size).toBe(0);
    expect(termRates([term(0, 1000), term(-30, 1000), term(1.5, 1000), term(Number.NaN, 1000)]).size).toBe(0);
    // The base is the shortest term that has a rate: a broken shorter term is skipped, not compared with.
    const r = termRates([term(7, null, null, Number.NaN), term(30, 3000), term(90, 8100)]);
    expect(r.has(7)).toBe(false);
    expect(r.get(30)?.savePercent).toBeNull();
    expect(r.get(90)?.savePercent).toBe(10);
  });

  it('a known rental of 0 (a term paid by its setup fee alone) shows $0 / month and no saving is measured against it', () => {
    const r = termRates([term(30, 0, 500), term(90, 300)]);
    expect(r.get(30)).toEqual({ days: 30, perMonthCents: 0, savePercent: null });
    expect(r.get(90)).toEqual({ days: 90, perMonthCents: 100, savePercent: null });
    // A free longer term against a paid shortest one saves 100%.
    expect(termRates([term(30, 10000), term(90, 0, 9000)]).get(90)).toEqual({ days: 90, perMonthCents: 0, savePercent: 100 });
  });

  it('a single term shows its price per month and no saving', () => {
    expect(termRates([term(30, 6400, 1900)]).get(30)).toEqual({ days: 30, perMonthCents: 6400, savePercent: null });
  });
});
