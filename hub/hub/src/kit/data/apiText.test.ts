// The API's text cleaning and size rules as the kit holds them (apiText.ts), for every page whose writes the API
// cleans this way (Support messages, abuse notice replies). The pages' own tests cover their limits; these pin the
// shared rule itself, so a change here shows in the kit.
import { describe, expect, it } from 'vitest';
import { MAX_CLEAN_PASSES, cleanOnce, cleanText, cleanedBodySize, textSize } from './apiText';

describe('cleanText: what the API would store', () => {
  it('folds every line break to LF, drops line-end space and invisible noise, and trims the outer blank lines', () => {
    expect(cleanText('\r\n a​ b \t\r\nc­\u0085d\u2028e\u2029f\r\n\r\n', false)).toBe(' a b\nc\nd\ne\nf');
  });

  it('keeps at most three line breaks in a row; a single line is trimmed on both sides', () => {
    expect(cleanText('a\n\n\n\n\n\nb', false)).toBe('a\n\n\nb');
    expect(cleanText('  subject \t', true)).toBe('subject');
  });

  it('keeps a joiner inside an emoji sequence and drops one that joins nothing', () => {
    const family = '\u{1F468}‍\u{1F469}';
    expect(cleanText(family, false)).toBe(family);
    expect(cleanText('a‍b', false)).toBe('ab');
    expect(cleanText('a️', false)).toBe('a');
  });

  it('answers composed text (NFC) and is a fixed point of one more pass', () => {
    const out = cleanText('é ​\n', false);
    expect(out).toBe('é');
    expect(cleanOnce(out, false)).toBe(out);
    expect(MAX_CLEAN_PASSES).toBe(4);
  });
});

describe('sizes: counted as the API counts them', () => {
  it('textSize counts code points, lines and the longest line after folding the line breaks', () => {
    expect(textSize('')).toEqual({ chars: 0, lines: 0, longestLine: 0 });
    expect(textSize('a\r\nbc')).toEqual({ chars: 4, lines: 2, longestLine: 2 });
    expect(textSize('\u{1F600}\u{1F600}')).toEqual({ chars: 2, lines: 1, longestLine: 2 });
    expect(textSize('a\rb\u0085c\u2028d\u2029e').lines).toBe(5);
  });

  it('cleanedBodySize measures the text the API would store: a line that cleaning shortens fits', () => {
    expect(cleanedBodySize('abc   \n\n')).toEqual({ chars: 3, lines: 1, longestLine: 3 });
  });

  it('past the raw bound the raw text is measured, uncleaned', () => {
    const raw = `${'x'.repeat(4 * 16000)} `;
    expect(cleanedBodySize(raw).chars).toBe(raw.length);
    expect(cleanedBodySize(raw.slice(1)).chars).toBe(raw.length - 2);
  });
});
