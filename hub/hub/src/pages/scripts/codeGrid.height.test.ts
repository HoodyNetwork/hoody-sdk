// The Code tab's grid (the editor and its versions) is as tall as its content. A least height guessed from the window
// (`max(24rem, calc(100dvh - 18rem))`) never made the editor taller, only added blank space under it, and in a detail pane,
// whose tab panel scrolls on its own, the panel scrolled about 200 px past the editor at 1440x900.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, 'parts', 'parts.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].map((m) => ({ sel: (m[1] ?? '').trim(), body: m[2] ?? '' }));

describe('the Code tab grid', () => {
  it('sets no height from the window, in any rule', () => {
    const grid = rules.filter((r) => /\.codeGrid\b/.test(r.sel));
    expect(grid.length).toBeGreaterThan(0);
    for (const r of grid) expect(r.body, r.sel).not.toMatch(/(?:min-|max-)?(?:block-size|height)\s*:[^;]*\b\d*\.?\d+(?:d|s|l)?vh\b/);
  });
});
