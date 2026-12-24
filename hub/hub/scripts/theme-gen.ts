// Hoody's tokens for made themes: tokens.css (through the look reader app/conformance/lookTokens.ts) → kit/theme/tokens.gen.json.
// The browser side of a made theme reads no CSS: it needs Hoody's token maps (light, dark, each highlight, each tokens.css
// condition, the charcoal sidebar's values), the numbers that make the recipes (kit/theme/recipes.ts) give Hoody's
// tokens back from Hoody's own seeds, the flat looks' empty shadow (kit/themes/console.css, paper.css), and a short hash that changes with the token names and the recipes. The data is a
// JSON module: kit/theme imports it (nothing parses it at run time) and it holds no code. themeTokenData writes
// nothing: kit/theme/tokens.gen.test.ts fails when the committed file no longer matches and writes it again with
// HUB_THEME_REGEN=1. `bun hub/scripts/theme-gen.ts` does the same write.
// Fails closed: a recipe naming a token outside the derived class, a derived colour with no recipe, a type shorthand or
// size not in the one shape it reads, or a fitted number that is not finite throws and nothing is written.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONDITIONS, DEFAULT, HIGHLIGHTS, TOKENS_CSS, tokenMap, tokenMapUnder, type Mode } from '../src/app/conformance/lookTokens';
import { seedsOf } from '../src/kit/theme/b0';
import { DERIVED, FOLLOWS, KEPT } from '../src/kit/theme/classes';
import { colour, oklab } from '../src/kit/theme/colour';
import { blendT, labOf, lineAlpha, rgbOf, type Lab } from '../src/kit/theme/lab';
import { COLOUR_RECIPES, DEPTH_NAMES, TYPE_SHORTHANDS, TYPE_SIZES, type ColourRecipe, type ModeRecipe } from '../src/kit/theme/recipes';
import type { Colours, ThemeSeeds } from '../src/kit/theme/schema';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const THEME_GEN_FILE = path.join(HERE, '..', 'src', 'kit', 'theme', 'tokens.gen.json');
const THEME_DIR = path.join(HERE, '..', 'src', 'kit', 'theme');
/** The sources the hash covers besides the names: the recipe choices and the code that applies them. */
export const HASHED_SOURCES = ['recipes.ts', 'derive.ts', 'lab.ts', 'css-colour-text.ts'] as const;
/** The shipped looks with no shadows, whose empty shadow is the flat depth's. */
export const FLAT_LOOKS = ['console', 'paper'] as const;

const num = (v: number, places: number) => {
  if (!Number.isFinite(v)) throw new Error(`theme-gen: a fitted number is not finite (${v})`);
  const r = Number(v.toFixed(places));
  return Object.is(r, -0) ? 0 : r;
};
const finite = (v: number) => {
  if (!Number.isFinite(v)) throw new Error(`theme-gen: a number is not finite (${v})`);
  return v;
};
const recipeFor = (r: ModeRecipe, mode: Mode): ColourRecipe => ('light' in r ? r[mode] : r);
/** What a map changes over a base map (names it sets to another value, or adds), as an object. */
const diff = (m: ReadonlyMap<string, string>, base: ReadonlyMap<string, string>) => Object.fromEntries([...m].filter(([k, v]) => base.get(k) !== v));
const perMode = <T>(f: (m: Mode) => T): Record<Mode, T> => ({ light: f('light'), dark: f('dark') });

/** The fit of one colour recipe on Hoody: [t, offset L, offset a, offset b, alpha]. */
function fitOne(name: string, r: ColourRecipe, seeds: Colours, hoody: ReadonlyMap<string, string>): number[] | null {
  if ('same' in r || 'clear' in r) return null;
  const c = colour(hoody, name);
  if (c[3] === 0) throw new Error(`theme-gen: ${name} is transparent in Hoody; its recipe must be { clear: true }`);
  const x = oklab(c) as Lab;
  const from = labOf(seeds[r.from]);
  const toward = r.toward ? labOf(seeds[r.toward]) : from;
  const t = r.toward ? blendT(from, toward, x) : 0;
  const tt = num(t, 6);
  const at = [0, 1, 2].map((i) => from[i]! + tt * (toward[i]! - from[i]!));
  // The alpha is kept as Hoody's value parses (a percent over 100 or a hex step over 255: one division, the same in every
  // engine), never rounded, so derive writes it back exactly (lab.ts colourText).
  return [tt, num(x[0] - at[0]!, 6), num(x[1] - at[1]!, 6), num(x[2] - at[2]!, 6), r.alpha ? finite(c[3]) : 1];
}

/** What kit/theme/tokens.gen.json holds. */
export interface ThemeTokenData {
  /** Says where the file comes from (JSON has no comments). */
  generated: string;
  /** 8 hex of the sha256 over every token name and the recipe sources (HASHED_SOURCES). */
  hash: string;
  /** Hoody read back as seeds (kit/theme/b0.ts seedsOf): what the recipes are fitted on, and what fills a proposal's gaps. */
  hoodySeeds: ThemeSeeds;
  /** Hoody's tokens per mode, as tokens.css declares them (no highlight, no condition). */
  hoody: Record<Mode, Record<string, string>>;
  /** What each highlight changes over its mode. */
  highlights: Record<string, Record<Mode, Record<string, string>>>;
  /** What each tokens.css condition changes over its mode. */
  conditions: Record<string, Record<Mode, Record<string, string>>>;
  /** The charcoal sidebar's values (light only), set over a map for the sidebar. */
  charcoal: Record<string, string>;
  /** Each colour recipe fitted on Hoody's seeds: [t, offset L, offset a, offset b, alpha]. */
  fit: Record<Mode, Record<string, number[]>>;
  /** How strongly Hoody's line seed shows over its card, per mode (lab.ts lineAlpha). */
  lineAlpha: Record<Mode, number>;
  /** Hoody's type sizes in px. */
  typePx: Record<string, number>;
  /** Hoody's type shorthands: [weight, size px, line height (px, or the token it reads), face]. */
  typeParts: Record<string, [number, number, number | string, 'head' | 'text' | 'mono']>;
  /** Hoody's shadows per mode (the soft depth). */
  shadows: Record<Mode, Record<string, string>>;
  /** The flat depth's shadow: what the flat looks (FLAT_LOOKS) write for every depth token in both modes. */
  flatShadow: string;
}

/** The data of kit/theme/tokens.gen.json, made from tokens.css and the recipes. */
export function themeTokenData(): ThemeTokenData {
  const derived = new Set<string>(Object.values(DERIVED).flat());
  const recipeNames = COLOUR_RECIPES.map(([n]) => n);
  for (const n of recipeNames) if (!derived.has(n)) throw new Error(`theme-gen: recipe for ${n}, which is not in the derived class`);
  const colourGroups = ['grounds', 'inks', 'lines', 'accent', 'link', 'ok', 'layout'] as const;
  for (const g of colourGroups) for (const n of DERIVED[g]) if (!recipeNames.includes(n)) throw new Error(`theme-gen: derived colour ${n} has no recipe`);
  if (new Set(recipeNames).size !== recipeNames.length) throw new Error('theme-gen: a colour has two recipes');

  const maps = perMode((m) => tokenMap(DEFAULT, m));
  const seeds = seedsOf(maps.light, maps.dark);
  const fit = perMode((mode) => {
    const out: Record<string, number[]> = {};
    for (const [n, r] of COLOUR_RECIPES) {
      const f = fitOne(n, recipeFor(r, mode), seeds.colours[mode], maps[mode]);
      if (f) out[n] = f;
    }
    return out;
  });
  // Not rounded: derive divides the same computation on Hoody's seeds by it, which must give exactly 1 (integer channels
  // in, one division out: the same in every engine).
  const lineAlphaOf = perMode((m) => finite(lineAlpha(rgbOf(seeds.colours[m].ink), rgbOf(seeds.colours[m].card), rgbOf(seeds.colours[m].line))));

  const typeParts: ThemeTokenData['typeParts'] = {};
  for (const n of TYPE_SHORTHANDS) {
    const v = (maps.light.get(n) ?? '').trim();
    const m = /^(\d{3}) (\d+(?:\.\d+)?)px\/(?:(\d+(?:\.\d+)?)px|var\((--lh-[\w-]+)\)) var\(--font-(head|text|mono)\)$/.exec(v);
    if (!m || v !== (maps.dark.get(n) ?? '').trim()) throw new Error(`theme-gen: ${n} is not "<weight> <n>px/<n>px|var(--lh-…) var(--font-…)" in both modes: ${v}`);
    typeParts[n] = [Number(m[1]), Number(m[2]), m[3] !== undefined ? Number(m[3]) : m[4]!, m[5] as 'head' | 'text' | 'mono'];
  }
  const typePx: Record<string, number> = {};
  for (const n of TYPE_SIZES) {
    const v = (maps.light.get(n) ?? '').trim();
    if (!/^\d+(?:\.\d+)?px$/.test(v) || v !== (maps.dark.get(n) ?? '').trim()) throw new Error(`theme-gen: ${n} is not one px size in both modes: ${v}`);
    typePx[n] = parseFloat(v);
  }
  const shadows = perMode((m) => Object.fromEntries(DEPTH_NAMES.map((n) => [n, (maps[m].get(n) ?? '').replace(/\s+/g, ' ').trim()])));
  // The flat depth: the one empty shadow the flat looks write for every depth token in both modes.
  const flat = new Set(FLAT_LOOKS.flatMap((look) => (['light', 'dark'] as const).flatMap((m) => DEPTH_NAMES.map((n) => (tokenMap(look, m).get(n) ?? '').replace(/\s+/g, ' ').trim()))));
  if (flat.size !== 1) throw new Error(`theme-gen: the flat looks (${FLAT_LOOKS.join(', ')}) do not write one shadow for every depth token: ${[...flat].join(' | ')}`);
  const flatShadow = [...flat][0]!;

  const charcoalAt = TOKENS_CSS.indexOf('[data-hx-sidebar="charcoal"]');
  const charcoalBody = TOKENS_CSS.slice(TOKENS_CSS.indexOf('{', charcoalAt) + 1, TOKENS_CSS.indexOf('}', charcoalAt));
  const charcoal = [...charcoalBody.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()] as const);
  if (charcoal.length < 8) throw new Error('theme-gen: the charcoal sidebar block was not found in tokens.css');

  const names = [...derived, ...Object.values(FOLLOWS).flat(), ...Object.values(KEPT).flat()].sort();
  const hash = createHash('sha256');
  hash.update(JSON.stringify(names));
  for (const f of HASHED_SOURCES) hash.update(`\n${f}\n`).update(fs.readFileSync(path.join(THEME_DIR, f), 'utf8'));

  return {
    generated: 'by hub/scripts/theme-gen.ts from kit/tokens.css and kit/theme/recipes.ts; regenerate with HUB_THEME_REGEN=1 bun run hub:vitest hub/src/kit/theme/tokens.gen.test.ts, never edit by hand',
    hash: hash.digest('hex').slice(0, 8),
    hoodySeeds: seeds,
    hoody: perMode((m) => Object.fromEntries(maps[m])),
    highlights: Object.fromEntries(HIGHLIGHTS.map((hl) => [hl, perMode((m) => diff(tokenMap(DEFAULT, m, hl), maps[m]))])),
    conditions: Object.fromEntries(CONDITIONS.map((c) => [c, perMode((m) => diff(tokenMapUnder(DEFAULT, m, '', c), maps[m]))])),
    charcoal: Object.fromEntries(charcoal),
    fit,
    lineAlpha: lineAlphaOf,
    typePx,
    typeParts,
    shadows,
    flatShadow,
  };
}

/** The text of kit/theme/tokens.gen.json: two-space JSON, each list of plain values on one line, a newline at the end. */
export function generateThemeTokens(): string {
  const text = JSON.stringify(themeTokenData(), null, 2).replace(/\[\n\s+([^[\]{}]*?)\n\s*\]/g, (_, inner: string) => `[${inner.split(/,\n\s+/).join(', ')}]`);
  return `${text}\n`;
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(THEME_GEN_FILE, generateThemeTokens());
  console.log(`theme-gen: wrote ${path.relative(process.cwd(), THEME_GEN_FILE)}`);
}
