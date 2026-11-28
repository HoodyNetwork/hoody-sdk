// usdText: the wallet amount formatter, moved verbatim from Billing's usd() so every page can use it.
// The same table as Billing's old usd tests.
import { describe, expect, it } from 'vitest';
import { USD_AMOUNT, buy, usdText } from './commerce-pure';
import { commerceRules } from './index';

describe('usdText_matches_old_usd', () => {
  it('formats the API wire form with thousands separators', () => {
    expect(usdText('0.00')).toBe('$0.00');
    expect(usdText('12.50')).toBe('$12.50');
    expect(usdText('999.99')).toBe('$999.99');
    expect(usdText('1234.50')).toBe('$1,234.50');
    expect(usdText('1000000.00')).toBe('$1,000,000.00');
  });

  it('anything that is not a D.CC amount is a dash, never a guess', () => {
    for (const bad of ['12.5', '-1.00', '1e3', '012.00', '', 'abc', '12.50 ', ' 1.00', null, undefined, 12, 12.5, {}]) {
      expect(usdText(bad), String(bad)).toBe('—');
    }
  });

  it('is reachable as commerceRules.usdText', () => {
    expect(commerceRules.usdText('1234.50')).toBe('$1,234.50');
  });
});

// The parser (cents) and the text formatter read one grammar: an amount one accepts, the other accepts; at the edges too.
describe('one USD grammar for the parser and the formatter', () => {
  const TABLE: Array<[string, boolean]> = [
    ['0.00', true], ['0.01', true], ['9999999999999.99', true], ['1000000000000.00', true],
    ['10000000000000.00', false], ['00.00', false], ['01.00', false], ['1.0', false], ['1.000', false], ['1', false],
    ['.50', false], ['-0.01', false], ['+1.00', false], ['1,000.00', false], ['1.00\n', false], ['\u0661.\u0660\u0660', false],
  ];
  it('both accept exactly what USD_AMOUNT accepts', () => {
    for (const [s, ok] of TABLE) {
      expect([s, USD_AMOUNT.test(s)]).toEqual([s, ok]);
      expect([s, buy.centsFromUsdString(s) !== null]).toEqual([s, ok]);
      expect([s, usdText(s) !== '—']).toEqual([s, ok]);
    }
  });
  it('an accepted amount reads back the same through cents and through text', () => {
    for (const [s, ok] of TABLE) {
      if (!ok) continue;
      const cents = buy.centsFromUsdString(s) as number;
      expect(buy.fmtCents(cents)).toBe(`$${s}`);
      expect(usdText(s).replace(/,/g, '')).toBe(`$${s}`);
    }
  });
});
