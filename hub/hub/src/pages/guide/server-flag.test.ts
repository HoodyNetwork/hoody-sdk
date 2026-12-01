// Vitest: the Guide's facts rail names the computer's server with its flag for every country (the Hub's flag face
// draws any of them on every system, kit/base.css), not only a short list. No code, no flag. The terminal draws the
// code (countryFlag.term.ts, flags.term.test.tsx).
import { describe, expect, it } from 'vitest';
import { serverFlag } from './data';

describe('guide: a server flag for every country', () => {
  it.each([['CH', '🇨🇭'], ['CL', '🇨🇱'], ['PL', '🇵🇱'], ['SG', '🇸🇬']])('%s gives %s', (code, flag) => {
    expect(serverFlag(code)).toBe(flag);
  });
  it.each([[''], ['CHE'], ['1A']])('%s gives no flag', (code) => {
    expect(serverFlag(code)).toBeUndefined();
  });
});
