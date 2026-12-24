// Seeds to tokens: derive(seeds, mode) gives every derived token (classes.ts DERIVED) of one mode, and nothing else.
// Colours follow the recipes (recipes.ts) with the numbers fitted on Hoody (tokens.gen.json), so Hoody's own seeds give
// Hoody's tokens back exactly (the same channels and the same alpha; derive.test.ts compares every one); every other
// token is a row of a fixed table picked by an enum, or a value made from one.
// No seed text reaches a value: a seed that is not exactly a "#rrggbb" colour or one of its list throws before
// anything is made. A value is only ever: a colour (`#rrggbb`, `rgb(r g b / p%)` for a see-through one, `transparent`);
// a px length or 0; a radius keyword from recipes.ts (999px, 50%) or an overflow keyword (visible, clip); a var() of a
// spacing or duration step, or 0ms; a font shorthand `<weight> <px>/<px or var(--lh-box-*)> var(--font-<face>)` with
// the sizes scaled; a font stack from recipes.ts; a shadow list from tokens.gen.json (Hoody's own, soft) or its flat
// shadow. Pure.
import { oklch } from './colour';
import { blend, colourText, fromLab, hexOf, inGamutLch, labOf, lineAlpha, rgbOf } from './lab';
import {
  COLOUR_RECIPES, DENSITY, DEPTH_NAMES, FACE_STACKS, MOTION, ROUND, ROUND_FIXED, SHAPE, SOLID_PICK, TYPE_SHORTHANDS, TYPE_SIZES,
  type ColourRecipe, type ModeRecipe,
} from './recipes';
import {
  CORNERS, DENSITIES, DEPTHS, FACES, HEADER_GROUNDS, LINE_WEIGHTS, MOTIONS, NAV_PICKS, RADIUS, ROLES, SCALES, type Colours, type ProposalSeeds, type ThemeSeeds,
} from './schema';
import GEN from './tokens.gen.json';

export type Mode = 'light' | 'dark';

// The generated data (tokens.gen.json, made by hub/scripts/theme-gen.ts), typed. tokens.gen.test.ts holds the file
// equal to a fresh run of the generator, so its shapes are the generator's.
type Fit = readonly [t: number, l: number, a: number, b: number, alpha: number];
type TypeParts = readonly [weight: number, size: number, lineHeight: number | string, face: 'head' | 'text' | 'mono'];
/** Hoody read back as seeds: what the recipes are fitted on, and what fills a proposal's gaps. */
export const HOODY_SEEDS = GEN.hoodySeeds as ThemeSeeds;
/** Hoody's shadows per mode (the soft depth). */
export const SHADOWS: Readonly<Record<Mode, Readonly<Record<string, string>>>> = GEN.shadows;
/** The flat depth's shadow: the empty shadow the flat looks write. */
export const FLAT_SHADOW: string = GEN.flatShadow;
const FIT = GEN.fit as unknown as Readonly<Record<Mode, Readonly<Record<string, Fit>>>>;
const LINE_ALPHA: Readonly<Record<Mode, number>> = GEN.lineAlpha;
const TYPE_PX: Readonly<Record<string, number>> = GEN.typePx;
const TYPE_PARTS = GEN.typeParts as unknown as Readonly<Record<string, TypeParts>>;

/** Seeds that are read and stored but change no token yet, so a screen that edits them can say "no effect yet".
 *  headerGround waits for a token that carries the top bar's ground (moving only the bar's search and pick plates
 *  would draw them on a bar that keeps its ground); derive.test.ts holds each to zero changed tokens, and every other
 *  seed to at least one. */
export const NO_EFFECT_YET = ['layout.headerGround'] as const;

const HEX = /^#[0-9a-f]{6}$/;
const oneOf = (list: readonly unknown[], v: unknown, what: string) => {
  if (!list.includes(v)) throw new Error(`derive: ${what} is not one of its list`);
};

/** Throws unless the seeds hold exactly the values the schema allows (derive is also called on hand-made objects). */
function assertSeeds(s: ThemeSeeds): void {
  for (const m of ['light', 'dark'] as const) for (const r of ROLES) if (typeof s.colours?.[m]?.[r] !== 'string' || !HEX.test(s.colours[m][r])) throw new Error(`derive: ${m}.${r} is not a #rrggbb colour`);
  oneOf(CORNERS, s.shape?.corner, 'corner');
  if (!Number.isInteger(s.shape.radius) || s.shape.radius < RADIUS.least || s.shape.radius > RADIUS.most) throw new Error('derive: radius out of range');
  oneOf(LINE_WEIGHTS, s.shape.lineWeight, 'line weight');
  oneOf(SCALES, s.type?.scale, 'scale');
  oneOf(FACES, s.type.head, 'head face');
  oneOf(FACES, s.type.text, 'text face');
  oneOf(DENSITIES, s.density, 'density');
  oneOf(MOTIONS, s.motion, 'motion');
  oneOf(DEPTHS, s.depth, 'depth');
  oneOf(NAV_PICKS, s.layout?.navPick, 'navPick');
  oneOf(HEADER_GROUNDS, s.layout.headerGround, 'headerGround');
}

/** A px number written with at most two decimals and no trailing zeros. */
const px = (v: number) => `${Number(v.toFixed(2))}px`;

/** One colour recipe of a mode. */
function colourOf(name: string, r: ColourRecipe, c: Colours, mode: Mode, lineScale: number, out: ReadonlyMap<string, string>): string {
  if ('clear' in r) return 'transparent';
  if ('same' in r) {
    const v = out.get(r.same);
    if (v === undefined) throw new Error(`derive: ${name} copies ${r.same}, which is not made before it`);
    return v;
  }
  const f = FIT[mode][name];
  if (!f) throw new Error(`derive: no fitted numbers for ${name} (${mode}); regenerate tokens.gen.json`);
  const from = labOf(c[r.from]);
  const lab = blend(from, r.toward ? labOf(c[r.toward]) : from, f[0], [f[1], f[2], f[3]]);
  const alpha = r.alpha === 'line' ? Math.min(1, f[4] * lineScale) : r.alpha === 'hoody' ? f[4] : 1;
  return colourText(fromLab(lab), alpha);
}

const recipeFor = (r: ModeRecipe, mode: Mode): ColourRecipe => ('light' in r ? r[mode] : r);

/** A proposal's seeds made whole: a missing dark half takes, role by role, Hoody dark's OKLCH lightness, the
 *  proposal's light hue, and the light chroma capped at Hoody dark's (and lowered further where that colour falls
 *  outside sRGB, so the lightness and hue hold); a missing layout key takes Hoody's. What comes out
 *  is only a candidate: it goes through the whole check like any other seed set. */
export function completeProposal(p: ProposalSeeds): ThemeSeeds {
  const dark =
    p.colours.dark ??
    (Object.fromEntries(
      ROLES.map((r) => {
        const [, lc, lh] = oklch(rgbOf(p.colours.light[r]));
        const [hl, hc] = oklch(rgbOf(HOODY_SEEDS.colours.dark[r]));
        return [r, hexOf(fromLab(inGamutLch(hl, Math.min(lc, hc), lh)))];
      }),
    ) as Colours);
  return {
    v: 1,
    colours: { light: p.colours.light, dark },
    shape: p.shape,
    type: p.type,
    density: p.density,
    motion: p.motion,
    depth: p.depth,
    layout: { navPick: p.layout.navPick ?? HOODY_SEEDS.layout.navPick, headerGround: p.layout.headerGround ?? HOODY_SEEDS.layout.headerGround },
  };
}

/** Every derived token of one mode, in a fixed order. */
export function derive(seeds: ThemeSeeds, mode: Mode): Map<string, string> {
  assertSeeds(seeds);
  const c = seeds.colours[mode];
  const out = new Map<string, string>();
  const base = LINE_ALPHA[mode];
  const lineScale = base > 0 ? lineAlpha(rgbOf(c.ink), rgbOf(c.card), rgbOf(c.line)) / base : 1;
  for (const [name, r] of COLOUR_RECIPES) out.set(name, colourOf(name, recipeFor(r, mode), c, mode, lineScale, out));
  if (seeds.layout.navPick === 'solid') for (const [name, r] of SOLID_PICK) out.set(name, colourOf(name, r, c, mode, lineScale, out));

  const { corner, radius } = seeds.shape;
  if (corner === 'round') {
    out.set('--r-0', px(radius + ROUND.r0));
    out.set('--r-1', px(radius + ROUND.r1));
    out.set('--r-2', px(radius + ROUND.r2));
    out.set('--r-swatch', px(Math.min(ROUND.swatchMost, radius)));
    for (const [n, v] of Object.entries(ROUND_FIXED)) out.set(n, typeof v === 'number' ? px(v) : v);
  } else for (const [n, v] of Object.entries(SHAPE[corner])) out.set(n, typeof v === 'number' ? px(v) : v);
  out.set('--bw', px(seeds.shape.lineWeight));

  const scale = seeds.type.scale;
  for (const n of TYPE_SIZES) out.set(n, px(TYPE_PX[n]! * scale));
  for (const n of TYPE_SHORTHANDS) {
    const [weight, size, lh, face] = TYPE_PARTS[n]!;
    out.set(n, `${weight} ${px(size * scale)}/${typeof lh === 'number' ? px(lh * scale) : `var(${lh})`} var(--font-${face})`);
  }
  out.set('--font-head', FACE_STACKS[seeds.type.head]);
  out.set('--font-text', FACE_STACKS[seeds.type.text]);

  for (const [n, v] of Object.entries(DENSITY[seeds.density])) out.set(n, v);
  for (const [n, v] of Object.entries(MOTION[seeds.motion])) out.set(n, v);
  for (const n of DEPTH_NAMES) {
    const soft = SHADOWS[mode][n];
    if (soft === undefined) throw new Error(`derive: no shadow for ${n} (${mode}); regenerate tokens.gen.json`);
    out.set(n, seeds.depth === 'soft' ? soft : FLAT_SHADOW);
  }
  return out;
}
