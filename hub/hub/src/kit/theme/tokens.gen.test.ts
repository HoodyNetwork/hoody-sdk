// @vitest-environment node
// kit/theme/tokens.gen.json against tokens.css and the recipes: the committed file must equal, byte for byte, what
// hub/scripts/theme-gen.ts makes from them today, and the module kit/theme imports must equal the file; HUB_THEME_REGEN=1
// writes the file again instead (then commit it). Every check below reads the file as it is on disk at that moment, so
// one regenerating run passes on what it wrote; the imported module was loaded before that write, so its check is left
// to the next run. Its maps must be the look reader's.
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FLAT_LOOKS, THEME_GEN_FILE, generateThemeTokens, themeTokenData, type ThemeTokenData } from '../../../scripts/theme-gen';
import { CONDITIONS, DEFAULT, HIGHLIGHTS, tokenMap, tokenMapUnder } from '../../app/conformance/lookTokens';
import { seedsOf } from './b0';
import { FLAT_SHADOW, HOODY_SEEDS, SHADOWS } from './derive';
import { DEPTH_NAMES } from './recipes';
import GEN from './tokens.gen.json';

const MODES = ['light', 'dark'] as const;
const REGEN = process.env.HUB_THEME_REGEN === '1';
/** The file as it is on disk now (after a regenerating run's write). */
const onDisk = (): ThemeTokenData => JSON.parse(readFileSync(THEME_GEN_FILE, 'utf8')) as ThemeTokenData;
/** A base map with a change list laid over it. */
const over = (base: Readonly<Record<string, string>>, change: Readonly<Record<string, string>>) => new Map(Object.entries({ ...base, ...change }));

describe('kit/theme/tokens.gen.json', () => {
  it('equals what theme-gen makes from tokens.css and the recipes (HUB_THEME_REGEN=1 rewrites it)', () => {
    const fresh = generateThemeTokens();
    if (REGEN) writeFileSync(THEME_GEN_FILE, fresh);
    expect(readFileSync(THEME_GEN_FILE, 'utf8') === fresh, 'kit/theme/tokens.gen.json is stale: run HUB_THEME_REGEN=1 bun run hub:vitest hub/src/kit/theme/tokens.gen.test.ts').toBe(true);
  });

  it('the file is a fresh run of theme-gen, the module kit/theme imports is the file, and derive reads that module', () => {
    expect(onDisk()).toEqual(themeTokenData());
    if (!REGEN) expect(GEN, 'the imported module differs from the file on disk').toEqual(onDisk());
    expect(HOODY_SEEDS).toBe(GEN.hoodySeeds);
    expect(SHADOWS).toBe(GEN.shadows);
    expect(FLAT_SHADOW).toBe(GEN.flatShadow);
  });

  it("holds Hoody's maps as the look reader builds them, per mode, highlight and condition", () => {
    const gen = onDisk();
    for (const m of MODES) {
      expect(new Map(Object.entries(gen.hoody[m]))).toEqual(tokenMap(DEFAULT, m));
      for (const hl of HIGHLIGHTS) expect(over(gen.hoody[m], gen.highlights[hl]![m]), `${m} ${hl}`).toEqual(tokenMap(DEFAULT, m, hl));
      for (const c of CONDITIONS) expect(over(gen.hoody[m], gen.conditions[c]![m]), `${m} ${c}`).toEqual(tokenMapUnder(DEFAULT, m, '', c));
    }
    expect(Object.keys(gen.highlights).sort()).toEqual([...HIGHLIGHTS].sort());
    expect(Object.keys(gen.conditions).sort()).toEqual([...CONDITIONS].sort());
    expect(Object.keys(gen.charcoal).length).toBeGreaterThan(8);
  });

  it("holds Hoody's own seeds, the flat looks' one empty shadow, and every fitted number is finite", () => {
    const gen = onDisk();
    expect(gen.hoodySeeds).toEqual(seedsOf(tokenMap(DEFAULT, 'light'), tokenMap(DEFAULT, 'dark')));
    for (const look of FLAT_LOOKS) for (const m of MODES) for (const n of DEPTH_NAMES) expect(tokenMap(look, m).get(n)?.trim(), `${look} ${m} ${n}`).toBe(gen.flatShadow);
    for (const m of MODES) for (const [n, f] of Object.entries(gen.fit[m])) expect(f.length === 5 && f.every(Number.isFinite), `${m} ${n}`).toBe(true);
    expect(gen.hash).toMatch(/^[0-9a-f]{8}$/);
  });
});
