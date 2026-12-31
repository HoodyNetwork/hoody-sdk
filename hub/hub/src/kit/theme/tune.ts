// The look Objects in a person's own colors: seven slider values to tokens, for light and for dark. Every position of every
// slider is a good one: the values are worked out in OKLCH from the look's own colors, and a color that would read too
// faint on its ground is moved until it reads (tune.test.ts judges a grid of all positions by kit/theme/rules.ts).
// The Hoody yellow and the colors of a state (green, orange, red) are never written here, and a main color near one of
// them is drawn as a quiet tone, so it is never taken for a state.
// Pure. The sheet that draws the text: kit/look/tuneSheet.ts. A value is only ever a color of colourText or a shadow of them.
import { deltaE, hueGap, oklch, over, ratio, type RGBA } from './colour';
import { colourText, fromLab, hexOf, inGamutLch, rgbOf } from './lab';

export type Mode = 'light' | 'dark';

/** Where the sliders stand. Hues in degrees (0 to 359), the rest from 0 to 100. */
export interface Tune {
  /** The ground's hue, and how much of it. */
  ground: number;
  tint: number;
  /** The main color's hue and strength: links, the chosen place, focus. */
  main: number;
  strength: number;
  /** How far ground, cards and lines stand apart. */
  contrast: number;
  /** How light the ground is in dark mode. */
  night: number;
  /** How light the ground is in light mode: a clear light gray at 0, almost white at 100. */
  day: number;
}
/** In the order an address carries them; `day` came last and may be missing there and in an older save. */
export const TUNE_KEYS = ['ground', 'tint', 'main', 'strength', 'contrast', 'night', 'day'] as const satisfies readonly (keyof Tune)[];
export const TUNE_MOST: Readonly<Record<keyof Tune, number>> = { ground: 359, tint: 100, main: 359, strength: 100, contrast: 100, night: 100, day: 100 };

/** The look's first colors, "Teal" among the ready ones. Everything below is worked out from them, and "today" in a
 *  comment means them. */
export const TEAL: Tune = { ground: 218, tint: 25, main: 214, strength: 96, contrast: 50, night: 50, day: 50 };

/** What a device draws that has chosen no colors: the designer's own, one set for light and one for dark. A set's brightness
 *  of the other mode draws nothing; light has the dark one's 15 there, so a first slider moved in light leaves the night as dark. */
export const DEFAULTS: Readonly<Record<Mode, Tune>> = {
  light: { ground: 302, tint: 0, main: 124, strength: 0, contrast: 38, night: 15, day: 51 },
  dark: { ground: 0, tint: 0, main: 0, strength: 60, contrast: 0, night: 15, day: 50 },
};
/** The colors a mode draws: a person's own, one set for both, or the default's. */
export const tuneIn = (own: Tune | null, mode: Mode): Tune => own ?? DEFAULTS[mode];

export const sameTune = (a: Tune, b: Tune): boolean => TUNE_KEYS.every((k) => a[k] === b[k]);

/** A stored or sent value as a tune, or null: every number whole and in its range. Only `day` may be missing: today's. */
export function tuneOf(v: unknown): Tune | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  const out = {} as Tune;
  for (const k of TUNE_KEYS) {
    const n = k === 'day' && o[k] === undefined ? TEAL.day : o[k];
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > TUNE_MOST[k]) return null;
    out[k] = n;
  }
  return out;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** 0 at `a` and before, 1 at `b` and after, even between. */
const ramp = (v: number, a: number, b: number) => clamp((v - a) / (b - a), 0, 1);
/** A slider with today's value inside: `lo` at 0, 1 at today's, `hi` at 100. */
const around = (v: number, today: number, lo: number, hi: number) => (v <= today ? lo + (1 - lo) * (v / today) : 1 + (hi - 1) * ((v - today) / (100 - today)));

const lch = (L: number, C: number, H: number): string => hexOf(fromLab(inGamutLch(clamp(L, 0, 1), C, H)));
const see = (hex: string, alpha: number): string => {
  const [r, g, b] = rgbOf(hex);
  return colourText([r, g, b], alpha);
};

// ── The main color ────────────────────────────────────────────────────────────────────────────────────────────────

/** The words' own color. */
const INK = { light: '#141413', dark: '#e5e7ea' } as const;
/** From here round to there a hue is far from every color of a state, and from the yellow. */
const FREE = { from: 187, full: 207, last: 338, to: 351 } as const;
/** What a main color near a state's hue keeps: under it a color has no hue to be mistaken (rules.ts GREY_CHROMA). */
const QUIET = 0.034;
/** The lightness of the main color, and the most chroma it takes far from the state hues. */
const MAIN = { light: { L: 0.4482, C: 0.165 }, dark: { L: 0.8181, C: 0.105 } } as const;

/** The most chroma of a main color of this hue. */
function mainMost(hue: number, mode: Mode): number {
  const free = Math.min(ramp(hue, FREE.from, FREE.full), 1 - ramp(hue, FREE.last, FREE.to));
  const { L, C } = MAIN[mode];
  // At night today's own hue is the calmer one: around it the strength ends where the look ships, and rises away from it.
  const top = mode === 'light' ? C : 0.0706 + (C - 0.0706) * ramp(hueGap(hue, TEAL.main), 0, 40);
  const [, a, b] = inGamutLch(L, top, hue);
  return QUIET + (Math.max(QUIET, Math.hypot(a, b)) - QUIET) * free;
}
const mainChroma = (t: Pick<Tune, 'main' | 'strength'>, mode: Mode) => (mainMost(t.main, mode) * t.strength) / 100;
/** How far a main color is plain ink, 0 to 1: with little color left it would be a gray, fainter than the words beside it,
 *  so a chosen place and a link take the ink instead. */
const plain = (t: Pick<Tune, 'main' | 'strength'>, mode: Mode) => 1 - ramp(mainChroma(t, mode), 0.015, 0.055);
/** The main color before it is held against its grounds: also what the slider's track shows. */
export function mainColour(t: Pick<Tune, 'main' | 'strength'>, mode: Mode): string {
  const { L } = MAIN[mode];
  return lch(L + (oklch(rgbOf(INK[mode]))[0] - L) * plain(t, mode), mainChroma(t, mode), t.main);
}
/** A link with no color of its own has a line at rest (kit/controls/Link.module.css), as in the looks Precise and Ink. */
const linkLine = (t: Tune, mode: Mode) => (plain(t, mode) > 0.4 ? 'underline 1px color-mix(in srgb, currentcolor 42%, transparent)' : 'none');

// ── Reading ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** `hex` moved darker (light mode) or lighter (dark mode), in small steps, until it reads at `floor` on every ground
 *  (or at the floor of that ground, where a list is given). */
function held(hex: string, grounds: readonly RGBA[], floor: number | readonly number[], mode: Mode): string {
  const [L, C, H] = oklch(rgbOf(hex));
  const step = mode === 'light' ? -0.004 : 0.004;
  let out = hex;
  for (let i = 1; i <= 160; i++) {
    const c = rgbOf(out);
    if (grounds.every((g, k) => ratio(c, g) >= (typeof floor === 'number' ? floor : floor[k]!))) return out;
    out = lch(L + i * step, C, H);
  }
  return out;
}

/** `ink` as a wash: today's strength, or more until it shows at `floor` over every ground it lies on. */
function wash(ink: string, alpha: number, on: readonly string[], floor: number): { text: string; alpha: number } {
  const [r, g, b] = rgbOf(ink);
  let a = alpha;
  while (a < 0.6 && !on.every((x) => ratio(over([r, g, b, a], rgbOf(x)), rgbOf(x)) >= floor)) a += 0.0025;
  a = Math.round(a * 1e4) / 1e4;
  return { text: see(ink, a), alpha: a };
}

/** The Hoody yellow never follows the sliders: a light ground keeps this distance and this contrast from it (rules.ts FIXED_FLOOR). */
const YELLOW = { hex: '#eeff22', distance: 0.1975, ratio: 1.006 } as const;
/** A light ground moved by as little as it takes until the yellow stands clear on it: a little darker, or lighter and with less of its hue. */
function clear(hex: string): string {
  const [L, C, H] = oklch(rgbOf(hex));
  const mark = rgbOf(YELLOW.hex);
  const stands = (x: string) => deltaE(mark, rgbOf(x)) >= YELLOW.distance && ratio(mark, rgbOf(x)) >= YELLOW.ratio;
  for (let i = 0; i <= 40; i++)
    for (const x of i === 0 ? [hex] : [lch(L + i * 0.0008, C * (1 - i * 0.02), H), lch(L - i * 0.0008, C, H)]) if (stands(x)) return x;
  return hex;
}
/** A realm's dots by day, each with the least contrast and distance it keeps from the grounds (rules.ts FIXED_FLOOR). */
const DOTS = {
  '--hx-r-red': ['#ff242b', 3.022, 0.3739], '--hx-r-orange': ['#ff7b24', 2.064, 0.2691], '--hx-r-yellow': ['#ffb41e', 1.419, 0.1943], '--hx-r-green': ['#61ff81', 1.038, 0.212],
  '--hx-r-teal': ['#26ffea', 1.00979947, 0.15870786], '--hx-r-blue': ['#3092ff', 2.506, 0.3149], '--hx-r-purple': ['#9e2dff', 2.878, 0.4047], '--hx-r-pink': ['#c2298a', 2.996, 0.3705],
} as const;
/** A dot a little darker, until it stands clear on every ground, or as clear as on that ground today (`was`) where that is less. */
function dot(hex: string, least: number, distance: number, on: readonly RGBA[], was: readonly RGBA[]): string {
  const [L, C, H] = oklch(rgbOf(hex));
  const today = was.map((g) => [Math.min(least, ratio(rgbOf(hex), g)), Math.min(distance, deltaE(rgbOf(hex), g))] as const);
  let out = hex;
  for (let i = 1; i <= 80 && !on.every((g, k) => ratio(rgbOf(out), g) >= today[k]![0] && deltaE(rgbOf(out), g) >= today[k]![1]); i++) out = lch(L - i * 0.004, C, H);
  return out;
}

// ── The tokens ────────────────────────────────────────────────────────────────────────────────────────────────────

/** A ground, a plate or a line of the look by day: how it stands under white, and how much of the hue it takes. */
const DAY = {
  '--hx-bg': '#f4f7f8', '--hx-fill': '#e7edef', '--hx-sec-bg': '#f0f4f5', '--hx-table-head-bg': '#f8fafb', '--hx-btn-line': '#cdd6d9',
  '--hx-btn-plate-hover': '#f0f4f5', '--hx-btn-plate-press': '#e3eaec', '--card-head': '#eef3f5', '--strip-bg': '#e4ebed', '--menu-line': '#c9d3d6',
  '--menu-sep': '#e2e9eb', '--menu-hover': '#e4edef', '--window-line': '#c9d3d6', '--hx-switch-off': '#dce0e1', '--hx-meter-track': '#dce0e1',
} as const;
/** The grays of words and marks by day (Studio's), each with the least it reads at. */
const DAY_WORDS = {
  '--hx-dim': ['#4f4f4a', 4.5], '--hx-muted-text': ['#5a5a54', 4.5], '--hx-faint': ['#62625c', 4.5], '--hx-tog-text': ['#65655f', 4.5],
  '--hx-muted-fill': ['#80807a', 3], '--hx-field-line': ['#878780', 3], '--hx-tag-neutral-dot': ['#80807a', 3],
} as const;
/** Words with a color of their own: written only when a deeper ground asks for a step. */
const DAY_FIXED = {
  '--hx-ok': '#146041', '--hx-warn-text': '#894006', '--hx-danger-text': '#a82716', '--hx-code-blue': '#275d54', '--hx-code-purple': '#2a5583', '--hx-code-pink': '#83451a',
  '--hx-code-word': '#2254c1', '--hx-code-key': '#11456f', '--hx-code-str': '#15674a', '--hx-code-num': '#733d18', '--hx-code-fn': '#785715',
} as const;

/** The night's grounds, plates and lines (kit/night.css, slate). */
const NIGHT = {
  '--night-strip': '#1e2125', '--night-ground': '#24272c', '--night-fill': '#292d32', '--night-card': '#2e3238', '--night-raised': '#373c43',
  '--night-plate': '#3a3f47', '--night-plate-hover': '#434951', '--night-plate-press': '#494f58', '--night-plate-line': '#4e555f', '--night-tint': '#3d434b',
  '--night-off': '#4e555f', '--night-track': '#4e555f', '--night-pop-line': '#5c646f', '--night-pop-sep': '#40464e', '--night-pop-hover': '#393e46',
  '--strip-tile': '#3b4048', '--strip-tile-over': '#4a505a',
} as const;
const NIGHT_WORDS = {
  '--night-dim': ['#ccd0d6', 4.5], '--night-muted': ['#b8bdc5', 4.5], '--night-muted-fill': ['#9ea5af', 4.5], '--night-field': ['#8b929d', 3], '--night-frame': ['#979ea8', 3],
} as const;
const NIGHT_FIXED = {
  '--hx-ok': '#82dfab', '--hx-warn-text': '#ffb772', '--hx-danger-text': '#ffa996', '--hx-do-danger-pressed': '#fbbaad', '--hx-code-blue': '#8ed7c2', '--hx-code-purple': '#a9cbf0', '--hx-code-pink': '#efbf95',
  '--hx-code-word': '#8db1f8', '--hx-code-key': '#c2e0fb', '--hx-code-str': '#8fbba7', '--hx-code-num': '#e6a538', '--hx-code-fn': '#f7e785',
} as const;
/** Near orange and red a ground keeps to a warm gray, so a warning on it stays a warning (rules.ts WARM_CHROMA). */
const WARM = { most: 0.0122, hues: [31, 58], reach: 46 } as const;
const groundMost = (hue: number) => (WARM.hues.some((h) => hueGap(hue, h) <= WARM.reach) ? WARM.most : 1);

type Out = Map<string, string>;
/** What a word keeps on each ground: `floor`, or what it reads at today where that is less, so a slider's first step is no jump. */
const least = (hex: string, floor: number, was: readonly RGBA[]) => was.map((g) => Math.min(floor, ratio(rgbOf(hex), g) + 0.02));
/** `was`: the same grounds as `on`, in today's colors. */
const words = (out: Out, list: Readonly<Record<string, readonly [string, number]>>, on: readonly RGBA[], was: readonly RGBA[], tint: (L: number) => [number, number], mode: Mode) => {
  for (const [name, [hex, floor]] of Object.entries(list)) {
    const [L] = oklch(rgbOf(hex));
    out.set(name, held(lch(L, ...tint(L)), on, least(hex, floor, was), mode));
  }
};
const fixed = (out: Out, list: Readonly<Record<string, string>>, on: readonly RGBA[], was: readonly RGBA[], mode: Mode) => {
  for (const [name, hex] of Object.entries(list)) {
    const now = held(hex, on, least(hex, 4.5, was), mode);
    if (now !== hex) out.set(name, now);
  }
};
/** The grounds words stand on: each plain, and with a pressed control inside a pressed or chosen row. */
function under(grounds: readonly string[], washed: readonly string[], ink: string, alpha: number, hover = alpha): RGBA[] {
  const [r, g, b] = rgbOf(ink);
  const on = (a: number, x: RGBA) => over([r, g, b, a], x);
  return [...grounds.map(rgbOf), ...[alpha, hover].flatMap((a) => washed.map((x) => on(a, on(alpha, rgbOf(x)))))];
}

/** How many times today's color a ground takes. */
const dayMuch = (t: Tune) => around(t.tint, TEAL.tint, 0, 5.4);
const dayApart = (t: Tune) => around(t.contrast, TEAL.contrast, 0.62, 1.62);
/** The lightness every ground takes by day beside its own, so their steps stay: down to a clear gray, or up by a part of
 *  what the page's ground has left to white. */
const dayShift = (t: Tune) =>
  t.day <= TEAL.day ? -0.07 * (1 - t.day / TEAL.day) : 0.7 * (1 - oklch(rgbOf(DAY['--hx-bg']))[0]) * dayApart(t) * ((t.day - TEAL.day) / (100 - TEAL.day));
/** What lies on a white button, which stays white: it has no part in the brightness. */
const ON_WHITE: ReadonlySet<string> = new Set(['--hx-btn-plate-hover', '--hx-btn-plate-press']);
const nightMuch = (t: Tune) => around(t.tint, TEAL.tint, 0, 3.4);
/** The night's grounds are a cooler blue than the day's; that step fades as the hue leaves today's. */
const nightHue = (t: Tune) => (t.ground + 40 * Math.max(0, 1 - hueGap(t.ground, TEAL.ground) / 40)) % 360;
const nightApart = (t: Tune) => around(t.contrast, TEAL.contrast, 0.72, 1.36);
const nightShift = (t: Tune) => (t.night <= TEAL.night ? -0.105 * (1 - t.night / TEAL.night) : 0.019 * ((t.night - TEAL.night) / (100 - TEAL.night)));
/** The night's card, the lightness the other grounds stand around. */
const PIVOT = 0.3156;

/** One ground, plate or line of the look in these colors, before it is held against another. */
function dayGround(t: Tune, name: keyof typeof DAY): string {
  const [L, C] = oklch(rgbOf(DAY[name]));
  return lch(1 - (1 - L) * dayApart(t) + (ON_WHITE.has(name) ? 0 : dayShift(t)), Math.min(C * dayMuch(t), groundMost(t.ground)), t.ground);
}
function nightGround(t: Tune, name: keyof typeof NIGHT): string {
  const [L, C] = oklch(rgbOf(NIGHT[name]));
  return lch(PIVOT + nightShift(t) + (L - PIVOT) * nightApart(t), Math.min(C * nightMuch(t), groundMost(t.ground)), nightHue(t));
}

function day(t: Tune): Out {
  const out: Out = new Map();
  const much = dayMuch(t);
  for (const name of Object.keys(DAY) as (keyof typeof DAY)[]) out.set(name, dayGround(t, name));
  const at = (name: string) => out.get(name)!;
  for (const name of ['--hx-bg', '--strip-bg', '--hx-table-head-bg']) out.set(name, clear(at(name)));
  const grounds = ['#ffffff', at('--hx-bg'), at('--strip-bg'), at('--hx-table-head-bg')].map(rgbOf);
  const before = ['#ffffff', DAY['--hx-bg'], DAY['--strip-bg'], DAY['--hx-table-head-bg']].map(rgbOf);
  for (const [name, [hex, least, distance]] of Object.entries(DOTS)) {
    const now = dot(hex, least, distance, grounds, before);
    if (now !== hex) out.set(name, now);
  }
  // The washes of a row and the hairlines show on a grayer ground as they do on today's.
  const washed = (alpha: number) => {
    const [r, g, b] = rgbOf(INK.light);
    const was = rgbOf(DAY['--hx-bg']);
    return wash(INK.light, alpha, [at('--hx-bg')], ratio(over([r, g, b, alpha], was), was));
  };
  for (const [name, alpha] of [['--hx-hover', 0.042], ['--hx-selected', 0.06], ['--hx-line', 0.12], ['--hx-line-2', 0.075], ['--hx-btn-line-hover', 0.4]] as const) out.set(name, washed(alpha).text);
  const press = washed(0.09);
  out.set('--hx-press', press.text);
  // A button under the pointer and a pressed one are each a step a person sees, however soft the rest is.
  out.set('--hx-btn-plate-hover', held(at('--hx-btn-plate-hover'), [rgbOf('#ffffff')], 1.09, 'light'));
  out.set('--hx-btn-plate-press', held(at('--hx-btn-plate-press'), [rgbOf(at('--hx-btn-plate-hover'))], 1.087, 'light'));
  // A line stands off its ground at least as far as today's, whatever the ground.
  out.set('--hx-btn-line', held(at('--hx-btn-line'), [rgbOf(at('--hx-fill')), rgbOf(at('--strip-bg'))], 1.2, 'light'));
  const on = under([at('--hx-fill'), at('--strip-bg')], [at('--hx-bg'), '#ffffff', at('--hx-sec-bg')], INK.light, press.alpha);
  const was = under([DAY['--hx-fill'], DAY['--strip-bg']], [DAY['--hx-bg'], '#ffffff', DAY['--hx-sec-bg']], INK.light, 0.09);
  words(out, DAY_WORDS, on, was, () => [Math.min(0.007 * much, 0.022), t.ground], 'light');
  fixed(out, DAY_FIXED, on, was, 'light');

  const main = held(mainColour(t, 'light'), on, 4.5, 'light');
  const [L, C, H] = oklch(rgbOf(main));
  const hue = C < 0.004 ? t.main : H;
  for (const n of ['--hx-blue', '--hx-blue-text', '--hx-focus', '--hx-selected-bar', '--nav-pick-ink', '--here-ink']) out.set(n, main);
  // A step darker, or lighter where it is nearly black already.
  out.set('--hx-blue-hover', lch(L < 0.3 ? L + 0.14 : L - 0.078, C * 0.82, hue));
  out.set('--link-line', linkLine(t, 'light'));
  // The strip under a message box's words stays at most today's step below their white.
  const [hL, hC, hH] = oklch(rgbOf(at('--hx-table-head-bg')));
  out.set('--deck-foot', lch(Math.max(hL, oklch(rgbOf(DAY['--hx-table-head-bg']))[0]), hC, hH));
  out.set('--me-bg', lch(0.9385, Math.min(C * 0.218, 0.026), hue));
  out.set('--me-line', lch(0.8704, Math.min(C * 0.381, 0.05), hue));
  // With none of the hue left, a shadow has none either.
  const shade = lch(0.24, 0.006 * much + 0.012 * Math.min(1, much), t.ground);
  out.set('--here-edge', `0 0 0 1px ${see(shade, 0.14)}, var(--sh-here)`);
  out.set('--sh-here', `0 1px 3px ${see(shade, 0.15)}`);
  out.set('--sh-control', `0 1px 0 #fff inset, 0 1px 2px ${see(shade, 0.12)}`);
  out.set('--sh-action', `0 1px 0 #ffffffa6 inset, 0 1px 2px ${see(shade, 0.2)}`);
  return out;
}

function night(t: Tune): Out {
  const out: Out = new Map();
  const much = nightMuch(t);
  const hue = nightHue(t);
  const shift = nightShift(t);
  for (const name of Object.keys(NIGHT) as (keyof typeof NIGHT)[]) out.set(name, nightGround(t, name));
  const at = (name: string) => out.get(name)!;
  const strong = mainColour(t, 'dark');
  const [, C0, H0] = oklch(rgbOf(strong));
  const mainHue = C0 < 0.004 ? t.main : H0;
  const of = (base: string, most2: number) => {
    const [L, C] = oklch(rgbOf(base));
    return lch(L + shift + (L - PIVOT) * (nightApart(t) - 1), Math.min((C * C0) / 0.0678, most2), mainHue);
  };
  for (const [n, base] of [['--night-here', '#34494f'], ['--night-pick', '#34494f'], ['--night-me', '#2b454c'], ['--night-me-line', '#3f6068']] as const) out.set(n, of(base, 0.055));
  // The plate of a neutral tag stays apart from the card under it (theme.tokens-contrast.test.ts asks for 1.2).
  out.set('--night-tint', held(at('--night-tint'), [rgbOf(at('--night-card'))], 1.2, 'dark'));
  // The steps of a button, the washes of a row and the hairlines: a deeper ground asks for more of each to be seen.
  out.set('--night-plate-hover', held(at('--night-plate-hover'), [rgbOf(at('--night-plate'))], 1.14, 'dark'));
  out.set('--night-plate-press', held(at('--night-plate-press'), [rgbOf(at('--night-plate-hover'))], 1.1, 'dark'));
  out.set('--night-plate-line', held(at('--night-plate-line'), [rgbOf(at('--night-ground'))], 1.4, 'dark'));
  const page = [at('--night-ground'), at('--night-card')];
  const layers = [...page, at('--night-raised')];
  const hover = wash(INK.dark, 0.05, page, 1.134);
  out.set('--hx-hover', hover.text);
  out.set('--hx-selected', wash(INK.dark, 0.08, page, 1.236).text);
  const press = wash(INK.dark, 0.09, page, 1.262);
  out.set('--hx-press', press.text);
  out.set('--hx-line', wash(INK.dark, 0.12, page, 1.325).text);
  out.set('--hx-line-2', wash(INK.dark, 0.07, page, 1.177).text);
  out.set('--hx-btn-line-hover', wash(INK.dark, 0.43, [...layers, at('--night-fill')], 3.02).text);

  const on = under([at('--night-fill'), at('--night-raised'), at('--night-tint'), at('--night-pop-hover'), at('--night-plate-press')], layers, INK.dark, press.alpha, hover.alpha);
  out.set('--hx-do-pressed', held('#cacbcf', on, 4.5, 'dark'));
  out.set('--hx-verdict-edge', held('#9d9d97', [rgbOf(at('--night-raised'))], 4.05, 'dark'));
  // A realm's violet dot stays as clear on a lighter card.
  let violet = '#b458ff';
  const [vL, vC, vH] = oklch(rgbOf(violet));
  const apart = [NIGHT['--night-ground'], NIGHT['--night-card'], NIGHT['--night-raised']].map((x) => Math.min(0.406, deltaE(rgbOf('#b458ff'), rgbOf(x))));
  for (let i = 1; i < 40 && layers.some((x, k) => deltaE(rgbOf(violet), rgbOf(x)) < apart[k]!); i++) violet = lch(vL + i * 0.004, vC, vH);
  if (violet !== '#b458ff') out.set('--hx-r-purple', violet);
  const was = under([NIGHT['--night-fill'], NIGHT['--night-raised'], NIGHT['--night-tint'], NIGHT['--night-pop-hover'], NIGHT['--night-plate-press']], [NIGHT['--night-ground'], NIGHT['--night-card'], NIGHT['--night-raised']], INK.dark, 0.09, 0.05);
  words(out, NIGHT_WORDS, on, was, () => [Math.min(0.0125 * much, 0.03), hue], 'dark');
  fixed(out, NIGHT_FIXED, on, was, 'dark');
  const main = held(strong, [...on, rgbOf(at('--night-pick'))], least('#8fd0dc', 4.5, [...was, rgbOf('#34494f')]), 'dark');
  const [L, C] = oklch(rgbOf(main));
  out.set('--night-blue', main);
  out.set('--link-line', linkLine(t, 'dark'));
  out.set('--hx-blue-hover', lch(Math.min(0.96, L + 0.068), C * 0.72, mainHue));
  out.set('--here-ink', lch(0.954, Math.min(C * 0.242, 0.02), mainHue));
  out.set('--sign-edge', lch(0.57 + shift / 2, Math.min(0.0125 * much, 0.03), hue));
  out.set('--night-shade', lch(0.15, 0.008 * much, hue));
  return out;
}

/** Every token a tune can write, as Teal has it: what the look's stylesheet says otherwise never shows through own colors. */
const plainOf = (list: Readonly<Record<string, readonly [string, ...unknown[]]>>) => Object.entries(list).map(([n, [hex]]) => [n, hex] as const);
const TEAL_ALL: Readonly<Record<Mode, readonly (readonly [string, string])[]>> = {
  light: [
    ...Object.entries(DAY), ...plainOf(DAY_WORDS), ...Object.entries(DAY_FIXED), ...plainOf(DOTS),
    ...(['--hx-blue', '--hx-blue-text', '--hx-focus', '--hx-selected-bar', '--nav-pick-ink', '--here-ink'] as const).map((n) => [n, '#0f5f6e'] as const),
    ['--hx-blue-hover', '#0a4853'], ['--link-line', 'none'], ['--deck-foot', '#f8fafb'], ['--me-bg', '#dfeef0'], ['--me-line', '#c0dade'],
    ['--hx-hover', see(INK.light, 0.042)], ['--hx-selected', see(INK.light, 0.06)], ['--hx-press', see(INK.light, 0.09)], ['--hx-line', see(INK.light, 0.12)],
    ['--hx-line-2', see(INK.light, 0.075)], ['--hx-btn-line-hover', see(INK.light, 0.4)],
    ['--here-edge', '0 0 0 1px #10263024, var(--sh-here)'], ['--sh-here', '0 1px 3px #10263026'], ['--sh-control', '0 1px 0 #fff inset, 0 1px 2px #1026301f'], ['--sh-action', '0 1px 0 #ffffffa6 inset, 0 1px 2px #10263033'],
  ],
  dark: [
    ...Object.entries(NIGHT), ...plainOf(NIGHT_WORDS), ...Object.entries(NIGHT_FIXED),
    ['--night-blue', '#8fd0dc'], ['--hx-blue-hover', '#b5e3eb'], ['--link-line', 'none'], ['--here-ink', '#e4f3f6'], ['--sign-edge', '#70787f'], ['--night-shade', '#0b0d10'],
    ['--night-here', '#34494f'], ['--night-pick', '#34494f'], ['--night-me', '#2b454c'], ['--night-me-line', '#3f6068'], ['--hx-r-purple', '#b458ff'],
    ['--hx-hover', see(INK.dark, 0.05)], ['--hx-selected', see(INK.dark, 0.08)], ['--hx-press', see(INK.dark, 0.09)], ['--hx-line', see(INK.dark, 0.12)],
    ['--hx-line-2', see(INK.dark, 0.07)], ['--hx-btn-line-hover', see(INK.dark, 0.43)], ['--hx-do-pressed', '#cacbcf'], ['--hx-verdict-edge', '#9d9d97'],
  ],
};
/** The tokens of a mode in these colors, over the look's own stylesheet (kit/themes/objects.css), which has the default's:
 *  none for those. */
export function tuneTokens(t: Tune, mode: Mode): ReadonlyMap<string, string> {
  if (sameTune(t, DEFAULTS[mode])) return new Map();
  if (sameTune(t, TEAL)) return new Map(TEAL_ALL[mode]);
  return new Map([...TEAL_ALL[mode], ...made(t, mode)]);
}
/** The tokens a tune works out, without the few that stay as Teal has them. */
export const made = (t: Tune, mode: Mode): ReadonlyMap<string, string> => (mode === 'light' ? day(t) : night(t));

/** A tune in the colors of a small picture: ground, strip, card, a line and the main color. Quick: made many at a time. */
export function tuneSwatch(t: Tune, mode: Mode): { ground: string; strip: string; card: string; line: string; main: string } {
  const main = mainColour(t, mode);
  return mode === 'light'
    ? { ground: dayGround(t, '--hx-bg'), strip: dayGround(t, '--strip-bg'), card: '#ffffff', line: dayGround(t, '--menu-line'), main }
    : { ground: nightGround(t, '--night-ground'), strip: nightGround(t, '--night-strip'), card: nightGround(t, '--night-card'), line: nightGround(t, '--night-pop-line'), main };
}

/** The background and the main color exactly as drawn. */
export function tuneHex(t: Tune, mode: Mode): { ground: string; main: string } {
  const m = sameTune(t, TEAL) ? new Map(TEAL_ALL[mode]) : made(t, mode);
  return mode === 'light' ? { ground: m.get('--hx-bg')!, main: m.get('--hx-blue')! } : { ground: m.get('--night-ground')!, main: m.get('--night-blue')! };
}

/** A shadow of a control: performance mode has none (kit/looks.after.css), with a person's own colors neither. */
export const isShadow = (name: string): boolean => name.startsWith('--sh-');

/** A person's own colors as CSS text over the look's own stylesheet, light and dark. */
export const tuneCss = (own: Tune): string =>
  (['light', 'dark'] as const)
    .map((mode) => {
      const all = [...tuneTokens(own, mode)];
      const rule = (when: string, some: readonly (readonly [string, string])[]) =>
        some.length ? `:root[data-hx-look][data-hx-theme="${mode}"][data-hx-skin="objects"]${when} {\n${some.map(([n, v]) => `  ${n}: ${v};\n`).join('')}}\n` : '';
      return rule('', all.filter(([n]) => !isShadow(n))) + rule(':not([data-hx-perf="on"])', all.filter(([n]) => isShadow(n)));
    })
    .join('');

/** What the Hub's first frame is made of (shell/firstLook.css): page, strip, fill. */
export const FIRST_TOKENS = ['--hx-bg', '--strip-bg', '--hx-fill'] as const;
/** Those three of a person's own colors. */
export function tuneFirst(t: Tune, mode: Mode): string[] {
  const m = sameTune(t, TEAL) ? new Map(TEAL_ALL[mode]) : made(t, mode);
  return (mode === 'light' ? FIRST_TOKENS : (['--night-ground', '--night-strip', '--night-fill'] as const)).map((n) => m.get(n)!);
}
