// @vitest-environment node
// Studio draws hoody.com's hairlines where the other looks draw outlines (SHORTFALLS in kit/theme/rules.ts names the
// lines). This test holds what says "button", "field" and "picked" in their place, so the lines cannot get fainter and
// nothing that stands in for them can go.
import { describe, expect, it } from 'vitest';
import { HIGHLIGHTS, tokenMap, type Mode } from '../../app/conformance/lookTokens';
import { colour, resolve } from '../theme/colour';
import { pairRatio } from '../theme/rules';

const MODES: readonly Mode[] = ['light', 'dark'];
const GROUNDS = ['--hx-bg', '--hx-card', '--hx-raised', '--hx-fill'] as const;
const maps = (mode: Mode) => ['', ...HIGHLIGHTS].map((hl) => tokenMap('studio', mode, hl));

describe('Studio: hairlines instead of outlines', () => {
  it.each(MODES)('%s: a button has a line, stronger under the pointer, and depth or a plate of its own', (mode) => {
    for (const t of maps(mode)) {
      for (const g of GROUNDS) {
        const line = pairRatio(t, '--hx-btn-line', g);
        expect(line, g).toBeGreaterThanOrEqual(1.4);
        expect(pairRatio(t, '--hx-btn-line-hover', g), g).toBeGreaterThan(line * 1.4);
      }
      expect(resolve(t, 'var(--sh-control)')).not.toMatch(/^0 0 #0000$/);
      // Its words are ink, never the muted grey of plain text.
      // The night is a soft one since 29 December (kit/night.css): 8:1 there, still far over the 4.5:1 of plain text.
      expect(pairRatio(t, '--hx-btn-text', '--hx-btn-plate')).toBeGreaterThanOrEqual(mode === 'dark' ? 8 : 12);
    }
  });
  it('dark: a button\'s plate is lighter than every ground it lies on, since a shadow is not seen there', () => {
    for (const t of maps('dark')) for (const g of GROUNDS) expect(colour(t, '--hx-btn-plate')[0], g).toBeGreaterThan(colour(t, g)[0]);
  });
  it.each(MODES)('%s: a field, which has no words of its own, keeps a line of 3:1 beside its fill and every ground', (mode) => {
    for (const t of maps(mode)) for (const g of ['--hx-input-bg', ...GROUNDS]) expect(pairRatio(t, '--hx-field-line', g), g).toBeGreaterThanOrEqual(3);
  });
  it('light: the picked segment stands apart by its words: ink beside muted ones, 3:1 between the two', () => {
    for (const t of maps('light')) expect(pairRatio(t, '--hx-tog-ink', '--hx-tog-text')).toBeGreaterThanOrEqual(3);
  });
  // On a gray ground the muted words cannot be 4.5:1 to read and 3:1 under the ink at once: reading goes first, and the
  // picked one has a lighter plate as well.
  it('dark: the picked segment has a lighter plate and brighter words, and the others can still be read', () => {
    for (const t of maps('dark')) {
      expect(pairRatio(t, '--hx-tog-ink', '--hx-tog-text')).toBeGreaterThanOrEqual(1.9);
      expect(pairRatio(t, '--hx-tog-text', '--hx-tog-track')).toBeGreaterThanOrEqual(4.5);
      expect(colour(t, '--hx-tog-thumb')[0]).toBeGreaterThan(colour(t, '--hx-tog-track')[0] + 16);
    }
  });
  it.each(MODES)('%s: the accent action is a soft rectangle with the corner of every control', (mode) => {
    const t = tokenMap('studio', mode);
    expect(resolve(t, 'var(--action-cut)')).toBe('0');
    expect(resolve(t, 'var(--r-action-end)')).toBe(resolve(t, 'var(--r-1)'));
  });
});
