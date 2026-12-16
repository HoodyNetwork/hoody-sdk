// Terminal glyphs: never an emoji-capable code point. Beyond the emoji-presentation ones, a text-presentation emoji
// (✉ ⚠ ✏ ☀ ▶ ✔ …, \p{Extended_Pictographic}) may still be drawn as a wide colour emoji by a terminal or its font
// fallback, and the row's cells then shift. ASCII (# * 0-9 are \p{Emoji} too) is always one cell.
import { describe, expect, it } from 'bun:test';
import { ICON_GLYPHS, PX_GLYPHS } from './icons.glyphs';

const pictographic = (s: string) => /\p{Extended_Pictographic}/u.test(s) || (/\p{Emoji}/u.test(s) && /[^\x20-\x7e]/.test(s));

describe('terminal icon glyphs', () => {
  it('none is emoji-capable', () => {
    const bad = [...Object.entries(ICON_GLYPHS), ...Object.entries(PX_GLYPHS).map(([n, c]) => [`px:${n}`, c] as const)]
      .filter(([, c]) => c.kind === 'glyph' && pictographic(c.glyph))
      .map(([n]) => n);
    expect(bad).toEqual([]);
  });

  it('the mail mark is a one-cell ASCII sign', () => {
    expect(ICON_GLYPHS.mail).toEqual({ kind: 'glyph', glyph: '@' });
  });
});
