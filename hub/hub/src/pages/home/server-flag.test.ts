// Vitest: a Home computer row carries its server's flag for every country (the Hub's flag face draws any of them on
// every system, kit/base.css), not only a short list: a paid bare-metal host in Switzerland, Chile or Poland shows
// its flag too. No country, or not a code, gives no flag. The terminal draws the code (countryFlag.term.ts).
import { describe, expect, it } from 'vitest';
import { rowOf } from './data';

const row = (country: unknown) => rowOf({ id: 'c0ffee000000000000000001', name: 'atlas', server: { city: 'Somewhere', country } } as Parameters<typeof rowOf>[0]);

describe('home: a server flag for every country', () => {
  it.each([['CH', '🇨🇭'], ['cl', '🇨🇱'], ['PL', '🇵🇱'], ['DE', '🇩🇪'], ['SG', '🇸🇬']])('%s gives %s', (code, flag) => {
    expect(row(code)?.flag).toBe(flag);
  });
  it.each([[undefined], [''], ['CHE'], [42]])('%s gives no flag', (code) => {
    expect(row(code)?.flag).toBeUndefined();
  });
});
