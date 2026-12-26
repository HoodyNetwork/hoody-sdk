// Vitest: the Plans grid spec measures something. Its alignment check loops over the rows it found, so with no row
// found it would pass without asserting anything; the spec counts the plan columns and requires a measured top for each.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const spec = readFileSync(join(import.meta.dirname, 'plans.grid.spec.ts'), 'utf8');

/** What one rule of a stylesheet declares, comments aside. */
const rule = (file: string, selector: string): Record<string, string> => {
  const css = readFileSync(join(import.meta.dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const at = css.indexOf(`\n${selector} {`);
  expect(at, `${file}: ${selector}`).toBeGreaterThan(-1);
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
  return Object.fromEntries(body.split(';').map((d) => d.split(/:(.*)/s).map((x) => x.trim())).filter(([k]) => k).map(([k, v]) => [k!, v ?? '']));
};

// The tiles of "Included with every plan" and the Compare plans table under them share one grid and one frame. The widths
// are the kit's (sheetWidths, DataTable.sheet.test.tsx): a third of what two hairlines leave. They meet the first tile only
// while the tiles are three equal columns with hairline gaps, and look alike only while both frames say the same.
describe('the tiles and the Compare plans table', () => {
  const tiles = rule('concept/Showroom.module.css', '.tiles');
  const sheet = rule('../../kit/data/DataTable.module.css', '.sheet');
  it('three equal tiles with a hairline between two: the table\'s label column is as wide as the first', () => {
    expect(tiles['grid-template-columns']).toBe('repeat(3, minmax(0, 1fr))');
    expect(tiles.gap).toBe('var(--sp-px)');
  });
  it('one frame: the same line, corner, card and inset', () => {
    expect(tiles.border).toBe('var(--sp-px) solid var(--hx-panel-line)');
    expect(sheet.border).toBe('var(--bw) solid var(--hx-panel-line)');
    expect(sheet['border-radius']).toBe(tiles['border-radius']);
    // Its rows are divided as the tiles are. Its columns keep the one column line of every table (conformance.surfaces).
    expect(rule('../../kit/data/DataTable.module.css', '.sheet .table')['--row-line']).toBe(tiles.background);
    expect(sheet['--col-line']).toBeUndefined();
    const tile = rule('concept/Showroom.module.css', '.tile');
    expect(sheet.background).toBe(tile.background);
    expect(sheet['--dt-first-inset']).toBe(tile.padding);
    // `clip` is no scroller: with `hidden` the table's head would stick to its own frame, never to the page.
    expect(sheet.overflow).toBe('clip');
  });
});

describe('plans.grid.spec.ts', () => {
  it('fails when no plan column is measured', () => {
    expect(spec).toMatch(/expect\(cards, 'plan columns'\)\.toBeGreaterThan\(1\)/);
    expect(spec).toMatch(/expect\(rows\.flat\(\)\.length[^)]*\)\.toBeGreaterThanOrEqual\(cards\)/);
    // And a grid of one card per row lines up with nothing: where columns fit, a row holds two or more.
    expect(spec).toMatch(/if \(width >= 760\) expect\(Math\.max\(\.\.\.rows\.map\(\(r\) => r\.length\)\)[^)]*\)\.toBeGreaterThanOrEqual\(2\)/);
  });
});
