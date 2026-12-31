// The colors written down for a look's small piece are the look's own: read against the stylesheets, in light and in dark.
import { describe, expect, it } from 'vitest';
import { tokenMap, type Mode } from '../../app/conformance/lookTokens';
import { LOOK_NAMES } from '../../shell/looks';
import { LOOK_CORNERS, LOOK_PIECES, type LookCorner } from './lookPieces';

const rgb = (hex: string): number[] => {
  const h = hex.slice(1);
  const six = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(six.slice(i, i + 2), 16));
};

/** The color a token holds: a hex value, another token, or two of them mixed in sRGB. */
function color(tokens: Map<string, string>, value: string): number[] {
  const v = value.trim();
  if (v.startsWith('#')) return rgb(v);
  const name = /^var\((--[\w-]+)\)$/.exec(v)?.[1];
  if (name) return color(tokens, tokens.get(name)!);
  const mix = /^color-mix\(in srgb, (.+) ([\d.]+)%, (.+)\)$/.exec(v);
  if (!mix) throw new Error(`a color this test cannot read: ${v}`);
  const [a, b, part] = [color(tokens, mix[1]!), color(tokens, mix[3]!), Number(mix[2]) / 100];
  return a.map((x, i) => x * part + b[i]! * (1 - part));
}

/** The corner of the look's cards, from --shape-card: a round one, one cut off, or steps. */
function corner(tokens: Map<string, string>): LookCorner {
  const shape = tokens.get('--shape-card')!;
  const round = /^inset\(0 round (.+)\)$/.exec(shape)?.[1];
  if (round) {
    let size = round;
    while (size.startsWith('var(')) size = tokens.get(size.slice(4, -1))!;
    return { kind: 'round', size: parseFloat(size) };
  }
  const cut = /^polygon\(0 0, 100% 0, 100% calc\(100% - ([\d.]+)px\)/.exec(shape)?.[1];
  return cut ? { kind: 'cut', size: Number(cut) } : { kind: 'step', size: Number(/^polygon\(([\d.]+)px 0,/.exec(shape)![1]) };
}

const NAMES = { ground: '--hx-bg', strip: '--strip-bg', card: '--hx-card', ink: '--hx-ink', link: '--hx-blue-text', action: '--hx-acc' } as const;

describe('the small piece of a look', () => {
  it('has one for every look', () => {
    expect(Object.keys(LOOK_PIECES).sort()).toEqual([...LOOK_NAMES].sort());
  });
  describe.each([...LOOK_NAMES])('%s', (look) => {
    it.each(['light', 'dark'] as const)('%s: the colors of its own tokens', (mode: Mode) => {
      const tokens = tokenMap(look, mode);
      const off = Object.entries(NAMES).filter(([part, token]) => {
        const want = color(tokens, `var(${token})`);
        return rgb(LOOK_PIECES[look][mode][part as keyof typeof NAMES]).some((x, i) => Math.abs(x - want[i]!) > 1);
      });
      expect(off.map(([part]) => `${part}: ${LOOK_PIECES[look][mode][part as keyof typeof NAMES]}`)).toEqual([]);
      expect(LOOK_CORNERS[look]).toEqual(corner(tokens));
    });
  });
});
