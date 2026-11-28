// A terminal theme that names no selection colour gets the terminal's own fallback, a faint white wash: on the Hub's
// light terminal a selection then showed nothing at all, and a person dragging over a link concluded that selecting
// did not work. Every preset names its selection colours, and they can be seen.
import { describe, expect, it } from 'vitest';
import { boardDefaults } from '../parts/tileInfo.pure';
import { themeOf } from './Preview';
import { PREVIEW_DEFAULTS, TERM_THEMES, themePreset, type TermTheme } from './themes';

const HEX = /^#[0-9a-f]{6}$/;
const channel = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel(((n >> 16) & 255) / 255) + 0.7152 * channel(((n >> 8) & 255) / 255) + 0.0722 * channel((n & 255) / 255);
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
const all: Array<[string, TermTheme]> = [...Object.entries(TERM_THEMES), ['the preview default', PREVIEW_DEFAULTS.theme]];

describe('terminal presets: a selection that shows', () => {
  it.each(all)('%s names an opaque selection colour, focused and not, that stands out from its background and keeps the text readable', (_id, t) => {
    expect(t.selectionBackground).toMatch(HEX);
    expect(t.selectionInactiveBackground).toMatch(HEX);
    expect(contrast(t.selectionBackground, t.background)).toBeGreaterThanOrEqual(1.3);
    expect(contrast(t.selectionInactiveBackground, t.background)).toBeGreaterThanOrEqual(1.15);
    expect(contrast(t.foreground, t.selectionBackground)).toBeGreaterThanOrEqual(3);
    expect(contrast(t.foreground, t.selectionInactiveBackground)).toBeGreaterThanOrEqual(3);
  });

  it('the Hub\'s own light and dark terminals (a Board tile, the Claude Code setup terminal) carry them', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const theme = boardDefaults('terminal', scheme).theme as Record<string, string>;
      expect(theme.selectionBackground).toMatch(HEX);
      expect(theme.selectionInactiveBackground).toMatch(HEX);
      expect(contrast(theme.selectionBackground as string, theme.background as string)).toBeGreaterThanOrEqual(1.3);
    }
  });

  it('a preset is still recognised: as written now, and as a tile stored it before presets named a selection', () => {
    for (const [id, t] of Object.entries(TERM_THEMES)) {
      expect(themePreset({ ...t })).toBe(id);
      const { selectionBackground: _a, selectionInactiveBackground: _b, ...old } = t;
      expect(themePreset(old)).toBe(id);
      // One colour changed, or only one of the two selection colours: a custom theme.
      expect(themePreset({ ...t, selectionBackground: '#123456' })).toBeNull();
      expect(themePreset({ ...old, selectionBackground: t.selectionBackground })).toBeNull();
      expect(themePreset({ ...old, red: '#000001' })).toBeNull();
    }
  });

  it('the preview keeps a custom theme\'s own selection colour and falls back to the default\'s', () => {
    expect(themeOf({ theme: { selectionBackground: '#abcdef' } }).selectionBackground).toBe('#abcdef');
    expect(themeOf({}).selectionBackground).toBe(PREVIEW_DEFAULTS.theme.selectionBackground);
  });
});
