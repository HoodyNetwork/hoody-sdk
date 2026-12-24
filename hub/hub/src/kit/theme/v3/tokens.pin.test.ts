// The layout tokens a theme may set (catalogue TOKENS) are the kit's own: each is a custom
// property of kit/tokens.css whose first (root) value is the token's default, inside its range, and the geometry
// layer reads it (theme/geometry.ts), so a theme's value reaches the layout. `content-max-centered` is a centred
// dashboard's measure (Layouts.module.css .centered).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TOKENS } from './catalogue';

const KIT = join(__dirname, '..', '..');
const tokensCss = readFileSync(join(KIT, 'tokens.css'), 'utf8');
const geometry = readFileSync(join(KIT, 'theme', 'geometry.ts'), 'utf8');

describe('catalogue TOKENS = kit/tokens.css', () => {
  for (const [name, t] of Object.entries(TOKENS)) {
    it(`--${name}: default ${t.def} px, in its range, read by the geometry layer`, () => {
      const m = tokensCss.match(new RegExp(`--${name}:\\s*(\\d+)px`));
      expect(m, `--${name} in tokens.css`).not.toBeNull();
      expect(Number(m![1])).toBe(t.def);
      expect(t.min).toBeLessThanOrEqual(t.def);
      expect(t.def).toBeLessThanOrEqual(t.max);
      expect((t.def - t.min) % t.step).toBe(0);
      expect(geometry).toContain(`'--${name}'`);
    });
  }

  it("a centred dashboard's measure is --content-max-centered", () => {
    const css = readFileSync(join(KIT, 'layouts', 'Layouts.module.css'), 'utf8');
    expect(css).toMatch(/max-inline-size:\s*calc\(var\(--content-max-centered\)/);
  });
});
