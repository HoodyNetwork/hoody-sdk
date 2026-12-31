// @vitest-environment node
// The account button's letter tile and caret room in the top bar. A look whose buttons are rounded (Studio) or have
// round ends (Aurora) drew the square tile over the button's own outline at its start corners and left the caret 6 px from the round end.
// Two tokens carry it: the tile's corner (--topbar-avatar-r) and the room after the caret (--topbar-account-pad-end).
// Their defaults keep every other look as it was. Read from the sources.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import { LOOK_NAMES, tokenMap } from '../app/conformance/lookTokens';
import { SKIN_BASE, SKINS } from './looks';

const bar = postcss.parse(readFileSync(join(import.meta.dirname, 'TopBar.module.css'), 'utf8'));
/** Every declaration of a selector, keyed by property, with the at-rule chain it sits under. */
const decls = (selector: string) => {
  const out: { prop: string; value: string; under: string }[] = [];
  bar.walkRules((r) => {
    if (r.selector !== selector) return;
    const chain: string[] = [];
    for (let p = r.parent; p && p.type === 'atrule'; p = p.parent) chain.unshift(`@${(p as postcss.AtRule).name} ${(p as postcss.AtRule).params}`);
    r.walkDecls((d) => {
      out.push({ prop: d.prop, value: d.value, under: chain.join(' ') });
    });
  });
  return out;
};
const ROUND_ENDS = ['aurora'];
// Studio's buttons, and those of the skins on it, are rounded plates: the tile follows the plate's corner, less the inset it
// stands at.
const ROUND_PLATE: readonly string[] = [SKIN_BASE, ...SKINS];
// Fresh draws its top bar frameless with a round letter tile; its buttons have no round ends, so the caret keeps its room.
const ROUND_TILE = ['fresh'];
const OTHERS = LOOK_NAMES.filter((l) => !ROUND_ENDS.includes(l) && !ROUND_PLATE.includes(l) && !ROUND_TILE.includes(l));

describe('the account button in the top bar', () => {
  it('draws its letter tile with the tile corner token, at every width', () => {
    expect(decls('.account > button > span:first-child')).toEqual([{ prop: 'border-radius', value: 'var(--topbar-avatar-r)', under: '' }]);
  });

  it('keeps its own room on the framed button, and takes the room after its caret from the token only where the caret shows', () => {
    const pad = decls('.account > button').filter((d) => d.prop.startsWith('padding'));
    expect(pad).toEqual([
      { prop: 'padding-inline', value: 'var(--sp-1) calc(var(--sp-1) + var(--sp-half))', under: '@media (width >= 768px)' },
      { prop: 'padding-inline-end', value: 'var(--topbar-account-pad-end)', under: '@media (width >= 1024px)' },
    ]);
  });

  it('shows the caret from the same width the token applies at', () => {
    const tsx = readFileSync(join(import.meta.dirname, 'TopBar.tsx'), 'utf8');
    expect(tsx).toContain("const narrow = useMedia('(width < 1024px)');");
    expect(tsx).toContain('<AccountMenu compact={narrow}');
    const menu = readFileSync(join(import.meta.dirname, 'Switchers.tsx'), 'utf8');
    expect(menu).toContain("{!compact && <Icon name=\"chevron-down\" size=\"sm\" />}");
    // The Hub's own button: only at the foot of the left menu, where it opens upward, it has dots instead.
    const own = readFileSync(join(import.meta.dirname, '../kit/person/PersonButton.tsx'), 'utf8');
    expect(own).toContain("{!compact && <Icon name={foot ? 'dots' : 'chevron-down'} size=\"sm\" />}");
    expect(tsx).not.toContain('place="foot"');
  });

  it('by default the tile is square and the caret keeps the room it had', () => {
    const base = tokenMap('hoody', 'light');
    expect(base.get('--topbar-avatar-r')).toBe('0');
    expect(base.get('--topbar-account-pad-end')).toBe('calc(var(--sp-1) + var(--sp-half))');
  });

  it('a look with round button ends draws a round tile and gives the caret more room, light and dark', () => {
    for (const look of ROUND_ENDS)
      for (const mode of ['light', 'dark'] as const) {
        const map = tokenMap(look, mode);
        expect(map.get('--topbar-avatar-r'), `${look} ${mode}`).toBe('var(--r-round)');
        expect(map.get('--topbar-account-pad-end'), `${look} ${mode}`).toBe('calc(var(--sp-2) + var(--sp-half))');
      }
  });

  it('a look with rounded plates draws a tile whose corner runs beside the plate\'s, and gives the caret more room, light and dark', () => {
    // The tile stands --sp-1 inside the button (its padding-inline above): its corner is the button's less that inset.
    for (const look of ROUND_PLATE)
      for (const mode of ['light', 'dark'] as const) {
        const map = tokenMap(look, mode);
        // A skin with a small corner names the tile's own: under the button's, never square.
        const corner = map.get('--topbar-avatar-r') ?? '';
        if (corner !== 'calc(var(--r-1) - var(--sp-1))') {
          expect(SKINS as readonly string[], `${look} ${mode}`).toContain(look);
          expect(parseFloat(corner), `${look} ${mode}`).toBeGreaterThan(0);
          expect(parseFloat(corner), `${look} ${mode}`).toBeLessThan(parseFloat(map.get('--r-1') ?? ''));
        }
        expect(map.get('--topbar-account-pad-end'), `${look} ${mode}`).toBe('calc(var(--sp-2) + var(--sp-half))');
      }
  });

  it('every other look keeps the defaults, light and dark', () => {
    expect(OTHERS.length).toBeGreaterThanOrEqual(4);
    for (const look of OTHERS)
      for (const mode of ['light', 'dark'] as const) {
        const map = tokenMap(look, mode);
        expect(map.get('--topbar-avatar-r'), `${look} ${mode}`).toBe('0');
        expect(map.get('--topbar-account-pad-end'), `${look} ${mode}`).toBe('calc(var(--sp-1) + var(--sp-half))');
      }
  });
});
