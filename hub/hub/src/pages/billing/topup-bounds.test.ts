// Vitest: the Add funds bounds. Availability may send a fractional bound (5.5): the help text shows it from the same
// cents the amount gate compares ("$5.50"), never a dash. Billing's read and core's top-up machine parse the answer with
// one parser (commerceRules.availabilityOf), and Billing's cents parser is core's.
import { describe, expect, it } from 'vitest';
import { commerceRules } from '@core';
import { amountFits, boundsText, centsFromUsd, presets } from './logic';

describe('top-up bounds', () => {
  it('fractional bounds show as money, from the cents the gate uses', () => {
    expect(boundsText({ min: 5.5, max: 10000 })).toEqual({ min: '$5.50', max: '$10,000.00' });
    expect(boundsText({ min: 2.5, max: 5 })).toEqual({ min: '$2.50', max: '$5.00' });
    const m = { key: 'card' as const, min: 5.5, max: 99.99 };
    expect(amountFits('5.49', m)).toBe(false);
    expect(amountFits('5.50', m)).toBe(true);
    expect(amountFits('99.99', m)).toBe(true);
    expect(amountFits('100.00', m)).toBe(false);
  });

  it('sub-cent bounds: one whole-cent interval, the minimum up and the maximum down, for the text, the gate and the send', async () => {
    const m = { key: 'card' as const, min: 5.004, max: 5.504 };
    expect(commerceRules.topUpCents(m)).toEqual({ min: 501, max: 550 });
    expect(boundsText(m)).toEqual({ min: '$5.01', max: '$5.50' });
    // The low end: $5.00 is under the server's 5.004; $5.01 is the first amount inside.
    expect(amountFits('5.00', m)).toBe(false);
    expect(amountFits('5.01', m)).toBe(true);
    // The high end: $5.50 is inside 5.504; $5.51 is over it.
    expect(amountFits('5.50', m)).toBe(true);
    expect(amountFits('5.51', m)).toBe(false);
    // Float edges stay whole cents (0.29 * 100 is not 28.99...).
    expect(commerceRules.topUpCents({ min: 0.29, max: 0.29 })).toEqual({ min: 29, max: 29 });
    // An interval with no whole cent in it fits nothing.
    expect(commerceRules.topUpCents({ min: 5.001, max: 5.009 })).toEqual({ min: 501, max: 500 });
    expect(amountFits('5.00', { key: 'card', min: 5.001, max: 5.009 })).toBe(false);
    expect(presets([{ key: 'card', min: 10.004, max: 20.004 } as never])).toEqual([20]);
  });

  it('bounds one hair past a whole cent: each end moves inward to the first whole cent inside', () => {
    // A remainder below a millionth of a cent is still a remainder: $5.00 is under 5.000000004.
    expect(commerceRules.topUpCents({ min: 5.000000004, max: 6 })).toEqual({ min: 501, max: 600 });
    expect(commerceRules.topUpCents({ min: 5.000000001, max: 5.009999999 })).toEqual({ min: 501, max: 500 });
    expect(commerceRules.topUpCents({ min: 1, max: 4.999999996 })).toEqual({ min: 100, max: 499 });
    // Exact cents stay where they are, from either side of the float.
    expect(commerceRules.topUpCents({ min: 5, max: 5.01 })).toEqual({ min: 500, max: 501 });
    expect(commerceRules.topUpCents({ min: 0.07, max: 0.29 })).toEqual({ min: 7, max: 29 });
    expect(amountFits('5.00', { key: 'card', min: 5.000000004, max: 6 })).toBe(false);
    expect(amountFits('5.01', { key: 'card', min: 5.000000004, max: 6 })).toBe(true);
  });

  it('one availability parser: enabled methods with bounds, defaults for a bound that is not an amount', () => {
    expect(commerceRules.availabilityOf({ card: { enabled: true, min_usd: 5.5, max_usd: 250 }, crypto: { enabled: true, min_usd: -1, max_usd: 'x' }, ai_credit_fee_bps: 250 })).toEqual({
      methods: [
        { key: 'card', min: 5.5, max: 250 },
        { key: 'crypto', min: 5, max: 10000 },
      ],
      feeBps: 250,
    });
    expect(commerceRules.availabilityOf({ card: { enabled: false }, crypto: { enabled: false } })).toEqual({ methods: [], feeBps: null });
    for (const bad of [null, {}, { card: { enabled: true } }, { card: { enabled: 'yes' }, crypto: { enabled: false } }]) expect(commerceRules.availabilityOf(bad)).toBeNull();
  });

  it("Billing's cents parser is core's", () => {
    expect(centsFromUsd).toBe(commerceRules.buy.centsFromUsdString);
    expect(centsFromUsd('12.50')).toBe(1250);
    expect(centsFromUsd('12.5')).toBeNull();
  });
});
