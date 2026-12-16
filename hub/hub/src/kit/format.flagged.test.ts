// flagged / unflagged: the one way a flag goes into a text label (flag, U+2002 en space, text) and back out.
import { describe, expect, it } from 'vitest';
import { flagged, unflagged } from './format';
import { FLAG_GAP } from './flag';

describe('flagged', () => {
  it('puts the flag and an en space in front of the text', () => {
    expect(FLAG_GAP).toBe('\u2002');
    expect(flagged('SG', 'Singapore')).toBe('🇸🇬\u2002Singapore');
    expect(flagged('de', '  Frankfurt ')).toBe('🇩🇪\u2002Frankfurt');
  });

  it('separates the address and location without leaving a gap for missing data', () => {
    const ip = '198.51.100.7';
    expect(flagged('DE', 'Germany', ip)).toBe(`${ip}\u2002🇩🇪\u2002Germany`);
    expect(flagged('DE', null, ip)).toBe(`${ip}\u2002🇩🇪`);
    expect(flagged(null, null, ip)).toBe(ip);
    expect(flagged(null, 'Unknown', ip)).toBe(`${ip}\u2002Unknown`);
    expect(flagged('DE', 'Germany', '  ')).toBe(flagged('DE', 'Germany'));
  });

  it('takes a flag already drawn as well as a code', () => {
    expect(flagged('🇸🇬', 'Singapore')).toBe('🇸🇬\u2002Singapore');
  });

  it('gives the text alone without a flag, the flag alone without text', () => {
    for (const code of [undefined, null, '', 'S', 'SGP', '1x', 7]) expect(flagged(code, 'Somewhere')).toBe('Somewhere');
    expect(flagged('SG', '')).toBe('🇸🇬');
    expect(flagged('SG', undefined)).toBe('🇸🇬');
    expect(flagged(null, null)).toBe('');
  });

  it('keeps RTL text in logical order after the flag', () => {
    const label = flagged('EG', 'مصر');
    expect(label).toBe('🇪🇬\u2002مصر');
    expect([...label][0]).toBe('🇪');
    expect(unflagged(label)).toBe('مصر');
  });
});

describe('unflagged', () => {
  it('drops a flag and its en space, so typeahead and search match the words', () => {
    expect(unflagged(flagged('SG', 'Singapore'))).toBe('Singapore');
    expect(unflagged(flagged('FR', 'France (FR)')).startsWith('Fr')).toBe(true);
  });

  it('leaves any other text as it is', () => {
    for (const text of ['Singapore', '', 'A\u2002B', 'Word\u2002next', '🇸🇬 Singapore', '\u2002lead']) expect(unflagged(text)).toBe(text);
  });
});
