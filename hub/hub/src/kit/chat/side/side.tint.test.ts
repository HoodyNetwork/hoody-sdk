// The side panel's changed lines have stronger grounds than a code block's (kit/data/codeTint.test.ts), over the card:
// every colour of the highlighter reads at 4.5:1 on them, in every look, light and dark, under every highlight.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { HIGHLIGHTS, LOOK_NAMES, lookLabel, tokenMap, type Mode } from '../../../app/conformance/lookTokens';
import { colour, over, ratio } from '../../theme/colour';

const css = readFileSync(join(import.meta.dirname, 'side.module.css'), 'utf8');
const INKS = ['--hx-code-word', '--hx-code-key', '--hx-code-str', '--hx-code-num', '--hx-code-fn', '--hx-muted', '--hx-ink', '--hx-ok', '--hx-danger-text'];
const MODES: readonly Mode[] = ['light', 'dark'];

/** A ground as written: a share of one token, the same rule in every look and mode. */
const tint = (name: string): [token: string, share: number] => {
  const all = [...css.matchAll(new RegExp(`${name}: color-mix\\(in srgb, var\\((--[\\w-]+)\\) (\\d+)%, transparent\\)`, 'g'))];
  expect(all, name).toHaveLength(1);
  expect(css.split(`${name}:`), `${name} is set once`).toHaveLength(2);
  return [all[0]![1]!, Number(all[0]![2]) / 100];
};

it.each(LOOK_NAMES.flatMap((look) => MODES.map((mode) => [lookLabel(look, mode), look, mode] as const)))('%s: code reads on added and removed lines', (_label, look, mode) => {
  const low: string[] = [];
  for (const hl of ['', ...HIGHLIGHTS]) {
    const theme = tokenMap(look, mode, hl);
    const card = colour(theme, '--hx-card');
    expect(card[3], 'nothing behind the panel shows through').toBe(1);
    for (const name of ['--desk-add', '--desk-cut']) {
      const [token, share] = tint(name);
      const [r, g, b] = colour(theme, token);
      const ground = over([r, g, b, share], card);
      for (const ink of INKS) {
        const got = ratio(over(colour(theme, ink), ground), ground);
        if (got < 4.5) low.push(`${ink} on ${name}${hl && `, highlight ${hl}`}: ${got.toFixed(2)}`);
      }
    }
  }
  expect(low).toEqual([]);
});
