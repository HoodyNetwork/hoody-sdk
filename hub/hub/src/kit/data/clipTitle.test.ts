// Vitest: clipTitleText, the native tooltip of a cut table cell. A country flag (a regional-indicator pair) becomes its
// country code in the title: a native tooltip is drawn in a system font, where the pair may not draw as a flag, and the
// code keeps the country (no dangling separator).
import { describe, expect, it } from 'vitest';
import { clipTitleText } from './clipTitle';

const facts = (shown: string, over: Partial<Parameters<typeof clipTitleText>[0]> = {}) => ({ cut: true, owned: false, raw: shown, shown, ...over });

describe('clipTitleText', () => {
  it('a cut cell showing "🇩🇪 Falkenstein" gets the title "DE Falkenstein"', () => {
    expect(clipTitleText(facts('🇩🇪 Falkenstein'))).toBe('DE Falkenstein');
  });
  it('every flag of the text becomes its code: a where cell keeps its country, no dangling "·"', () => {
    expect(clipTitleText(facts('198.51.100.7 · 🇩🇪'))).toBe('198.51.100.7 · DE');
    expect(clipTitleText(facts('🇫🇮 Helsinki, 🇸🇬 Singapore'))).toBe('FI Helsinki, SG Singapore');
    expect(clipTitleText(facts('198.51.100.7 · 🇩🇪'))).not.toMatch(/[\u{1F1E6}-\u{1F1FF}]|·$/u);
  });
  it('a cell that is only a flag gets its code', () => {
    expect(clipTitleText(facts('🇩🇪'))).toBe('DE');
  });
  it('text without a flag is kept as shown, and a cell that is not cut or is owned gets none', () => {
    expect(clipTitleText(facts('  Falkenstein,\n Saxony '))).toBe('Falkenstein, Saxony');
    expect(clipTitleText(facts('🇩🇪 Falkenstein', { cut: false }))).toBeNull();
    expect(clipTitleText(facts('🇩🇪 Falkenstein', { owned: true }))).toBeNull();
  });
});
