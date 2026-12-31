// Code on a changed line: every colour of the highlighter reads at 4.5:1 on the ground of an added and of a removed line,
// as mixed in Ids.module.css, in every look, light and dark, under every highlight. theme.tokens-contrast.test.ts has the
// same colours on the plain grounds.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { HIGHLIGHTS, LOOK_NAMES, lookLabel, tokenMap, type Mode } from '../../app/conformance/lookTokens';
import { colour, over, ratio } from '../theme/colour';

const css = readFileSync(join(import.meta.dirname, 'Ids.module.css'), 'utf8');
const INKS = ['--hx-code-word', '--hx-code-key', '--hx-code-str', '--hx-code-num', '--hx-code-fn', '--hx-muted', '--hx-ink', '--hx-ok', '--hx-danger'];
const MODES: readonly Mode[] = ['light', 'dark'];

const tint = (rule: string): [token: string, share: number] => {
  const m = new RegExp(`\\n\\.${rule} \\{\\s*background: color-mix\\(in srgb, var\\((--[\\w-]+)\\) (\\d+)%, transparent\\)`).exec(css)!;
  return [m[1]!, Number(m[2]) / 100];
};
/** The block's own ground, under the line's. The base look's is lighter in dark than another look's: one look says nothing about the rest. */
const BLOCK = /\n\.code \{[^}]*?\n\s*background: var\((--[\w-]+)\);/.exec(css)![1]!;

it.each(LOOK_NAMES.flatMap((look) => MODES.map((mode) => [lookLabel(look, mode), look, mode] as const)))('%s: code reads on added and removed lines', (_label, look, mode) => {
  const low: string[] = [];
  for (const hl of ['', ...HIGHLIGHTS]) {
    const theme = tokenMap(look, mode, hl);
    const block = colour(theme, BLOCK);
    expect(block[3], 'nothing behind the block shows through').toBe(1);
    for (const rule of ['lineIns', 'lineDel']) {
      const [token, share] = tint(rule);
      const [r, g, b] = colour(theme, token);
      const ground = over([r, g, b, share], block);
      for (const ink of INKS) {
        const got = ratio(over(colour(theme, ink), ground), ground);
        if (got < 4.5) low.push(`${ink} on ${rule}${hl && `, highlight ${hl}`}: ${got.toFixed(2)}`);
      }
    }
  }
  expect(low).toEqual([]);
});
