// passwordStrength.ts: the meter's five steps, and Generate's output (always passes the API rule, scores Very strong,
// draws only from the Web Crypto source it is given).
import { describe, expect, it, vi } from 'vitest';
import { passwordFitsRule } from '@core/signin';
import { GENERATE_LENGTH, GENERATE_SETS, generatePassword, randomSource, scorePassword, type RandomSource } from './passwordStrength';

describe('scorePassword', () => {
  it.each([
    ['', 0],
    ['a', 1],
    ['abcdefg', 1],
    ['abcdefghijkl', 1], // 12, one kind
    ['abcdefghijk1', 2], // 12, two kinds
    ['Abcdefghijk1', 3], // 12, three kinds: what the API asks for
    ['Abcdefghij1!', 3], // 12, four kinds but under 14
    ['Abcdefghijk1!x', 4], // 14, four kinds
    ['Abcdefghijkl1', 3],
    ['Ab1!', 1], // four kinds, short
    ['Abcdefghijkl ', 2], // a space is no kind: two, as the API's rule counts it (not "3 of 4")
    ['abcdefghijk é', 1], // nor is a letter outside A-Z
    // Length is counted in code points, as the rule counts it (core/signin passwordLength): an emoji is one character.
    ['Abcdefghi1\u{1F600}', 1], // 11 code points (12 UTF-16 units), three kinds: under 12, so never "Strong"
    ['Abcdefghij1\u{1F600}', 3], // 12 code points
    ['Abcdefghij1!\u{1F600}', 3], // 13 code points (14 UTF-16 units), four kinds: under 14
    ['Abcdefghijk1!\u{1F600}', 4], // 14 code points
  ] as const)('%j scores %i', (pw, score) => {
    expect(scorePassword(pw)).toBe(score);
  });
});

describe('the meter and the rule count one length', () => {
  it('a level that means "meets the rule" (3 or more) is never shown for a password the rule refuses', () => {
    for (const pw of ['Abcdefghi1\u{1F600}', 'Aa1' + '\u{1F600}'.repeat(8), 'Abcdefghij1\u{1F600}', 'Aa1' + '\u{1F600}'.repeat(9), 'Abcdefghijk1']) {
      expect([pw, scorePassword(pw) >= 3]).toEqual([pw, passwordFitsRule(pw)]);
    }
  });
});

describe('generatePassword', () => {
  it('20 characters, all four kinds, passes the API rule, scores 4, only from the sets', () => {
    const allowed = new Set(GENERATE_SETS.join(''));
    for (let i = 0; i < 200; i++) {
      const pw = generatePassword(globalThis.crypto);
      expect(pw).toHaveLength(GENERATE_LENGTH);
      for (const set of GENERATE_SETS) expect([...pw].some((c) => set.includes(c))).toBe(true);
      expect([...pw].every((c) => allowed.has(c))).toBe(true);
      expect(passwordFitsRule(pw)).toBe(true);
      expect(scorePassword(pw)).toBe(4);
    }
  });

  it('draws only from the source it is given, and rejects the biased tail', () => {
    // The first draw is from the 25 small letters (largest multiple 250): 255 is drawn again, then 0 picks index 0.
    const bytes = [255, 0];
    const source = { getRandomValues: vi.fn(<T extends ArrayBufferView | null>(buf: T): T => { (buf as unknown as Uint8Array)[0] = bytes.length ? (bytes.shift() as number) : 0; return buf; }) };
    const pw = generatePassword(source as unknown as RandomSource);
    expect(source.getRandomValues.mock.calls.length).toBeGreaterThan(GENERATE_LENGTH);
    expect(pw).toHaveLength(GENERATE_LENGTH);
  });

  it('no Web Crypto: no source', () => {
    const saved = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
    try {
      expect(randomSource()).toBeNull();
    } finally {
      if (saved) Object.defineProperty(globalThis, 'crypto', saved);
    }
  });
});
