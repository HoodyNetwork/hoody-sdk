// Vitest (source): the Logs page adds no padding above its filters, so the page header keeps the same gap to the first block
// as on every other page.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

/** The padding declarations of every rule for exactly this selector, those inside @container too. */
function paddings(selector: string): string[] {
  const css = readFileSync(path.join(__dirname, 'Logs.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1]!.split(',').some((s) => s.trim() === selector));
  expect(rules.length, `${selector} stands in Logs.module.css`).toBeGreaterThan(0);
  return rules.flatMap((m) => m[2]!.split(';').map((d) => d.trim()).filter((d) => d.startsWith('padding')));
}

it('the filters have no padding, and the page has none above them', () => {
  expect(paddings('.tools')).toEqual([]);
  expect(paddings('.page')).toEqual(['padding-block-end: var(--sp-6)']);
});
