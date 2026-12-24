// A FeaturePlate hero sentence (PlateSentence hero: Billing > Bare metal's "Spawn thousands of computers on one
// physical server") on a wide plate is the look's display face at most at Hoody's display size, 34 px. Hoody's own
// look draws it exactly as before (its display is 34 px); a look whose display is larger (Studio's reaches 52 px under
// a 40 px title) draws it at 34 px. Narrower plates keep the same face at 28 px, then at --fs-xl. The browser check of the
// drawn sizes in every look is pages/billing/servers-table-looks.spec.ts.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const kit = join(here, '..');
const strip = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');
const plate = strip(readFileSync(join(here, 'FeaturePlate.module.css'), 'utf8'));
const base = strip(readFileSync(join(kit, 'tokens.css'), 'utf8'));
const looks = Object.fromEntries(readdirSync(join(kit, 'themes')).filter((f) => f.endsWith('.css')).map((f) => [f.replace(/\.css$/, ''), strip(readFileSync(join(kit, 'themes', f), 'utf8'))]));

/** Hoody's display size: the most a wide plate's hero draws in any look. */
const HOODY_DISPLAY = 34;

/** The first value a stylesheet declares for a custom property (its :root rule, before any media query's). */
const declared = (css: string, prop: string): string | undefined => new RegExp(`${prop}\\s*:\\s*([^;]+);`).exec(css)?.[1]?.trim();

/** The largest px size a font shorthand draws at (a clamp's most; a var() resolved in the look, then the base). */
function largest(value: string, look: string): number {
  const v = value.replace(/var\((--fs-[\w-]+)\)/g, (_, p: string) => declared(look, p) ?? declared(base, p) ?? '0px');
  const clamp = /clamp\(\s*[\d.]+px[^,]*,[^,]+,\s*([\d.]+)px\s*\)/.exec(v);
  if (clamp) return Number(clamp[1]);
  const px = /(?:^|\s)([\d.]+)px(?=\s*\/|\s|$)/.exec(v);
  return px ? Number(px[1]) : Number.NaN;
}

/** The px size a look's display token draws at on a desktop (its largest), the look's own or the base's. */
const displayOf = (look: string): number => largest(declared(look, '--t-display') ?? declared(base, '--t-display')!, look);

/** The declarations of every `.hero [data-hub-heading]` rule, in source order (the wide plate's first). */
const heroRules = [...plate.matchAll(/\.hero \[data-hub-heading\]\s*\{([^}]*)\}/g)].map((m) => m[1]!);
const decl = (rule: string, prop: string): string | undefined => new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*([^;]+);`).exec(rule)?.[1]?.trim();

describe('FeaturePlate hero sentence', () => {
  it('on a wide plate: the display face, its size at most 34 px (the wrapper carries the display, so 1em is its size)', () => {
    expect(decl(/(?:^|\})\s*\.hero\s*\{([^}]*)\}/.exec(plate)?.[1] ?? '', 'font')).toBe('var(--t-display)');
    expect(decl(heroRules[0]!, 'font')).toBe('var(--t-display)');
    expect(decl(heroRules[0]!, 'font-size')).toBe(`min(1em, ${HOODY_DISPLAY}px)`);
  });

  it('narrower plates keep the display face (a sentence is never in the figures\' face): 28 px under 860 px, --fs-xl under 480 px', () => {
    expect(heroRules.slice(1).map((r) => decl(r, 'font'))).toEqual([undefined, undefined]);
    expect(plate).toMatch(/@container \(width < 860px\)\s*\{\s*\.hero \[data-hub-heading\]\s*\{\s*font-size: min\(1em, 28px\);/);
    expect(plate).toMatch(/@container \(width < 480px\)\s*\{\s*\.hero \[data-hub-heading\]\s*\{\s*font-size: var\(--fs-xl\);/);
  });

  it('its line height leaves room for a second line', () => {
    expect(decl(heroRules[0]!, 'line-height')).toBe('var(--lh-tight)');
  });

  it("Hoody's own look draws its 34 px display unchanged", () => {
    expect(displayOf('')).toBe(HOODY_DISPLAY);
  });

  for (const [name, look] of Object.entries(looks)) {
    it(`${name}: a wide plate's hero draws at most at Hoody's 34 px, and at 34 px where its display is larger`, () => {
      const display = displayOf(look);
      expect(Number.isFinite(display), 'the display token resolves').toBe(true);
      expect(Math.min(display, HOODY_DISPLAY)).toBe(HOODY_DISPLAY);
    });
  }
});
