// Tokens to cells: the one place the kit's scales become terminal values.
// Spacing: the web scale is --sp-0..10 (0..64 px on a 4 px base); a cell is about 8 px wide and 16 px tall.
// Colours: one table per theme (dark, light) and tier, from kit/tokens.css (tokens.contrast.term.test.ts holds the exact
// values to that file, every text/ground pair to 4.5:1 and every line to 3:1). The theme follows the terminal's own
// background (app/run.ts). The only runtime import is the engine's colour type (erased), so build-time scripts can
// import this module; the engine's colour maker is handed in by prim/otui.ts (setPaint).
// The theme is one module-level value per process, not per mount: a mount sets it before its first frame and app/run.ts
// puts the previous value back when that mount ends, which is right for one mount at a time; two mounts alive at once in
// one process would share (and overwrite) it.
export type Gap = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

/** --sp-N in pixels. */
export const SP_PX: Readonly<Record<Gap, number>> = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 7: 32, 8: 40, 9: 48, 10: 64 };

/**
 * THE spacing scale (gap, padding, margin), px to cells. The one source: prim's cols()/rows() and the CSS translator
 * (scripts/term/css-translate/units.ts) both read it. Steps are [upper bound exclusive, cells].
 * Horizontal: 3 px or more is at least one column (zero would glue words); 16 px is 2, 24 px is 3; past 40 px one
 * more column per 16 px. Vertical: under 12 px is no row (4 and 8 px between stacked lines would double every list);
 * 12-20 px is one blank row; 24-40 px is 2; then one more per 24 px.
 */
export const SPACE = {
  CELL_W_PX: 8,
  CELL_H_PX: 16,
  COL_STEPS: [[3, 0], [14, 1], [22, 2], [36, 3], [48, 4]] as ReadonlyArray<readonly [number, number]>,
  /** Above the last step: + 1 column per this many px over 40. */
  COL_TAIL_PX: 16,
  ROW_STEPS: [[12, 0], [24, 1], [48, 2]] as ReadonlyArray<readonly [number, number]>,
  /** Above the last step: + 1 row per this many px over 24. */
  ROW_TAIL_PX: 24,
} as const;

/** Spacing px to cells on one axis ('h' columns, 'v' rows). Negative values mirror the positive scale. */
export function spaceCells(px: number, axis: 'h' | 'v'): number {
  if (px < 0) return -spaceCells(-px, axis);
  if (px === 0) return 0;
  const steps = axis === 'h' ? SPACE.COL_STEPS : SPACE.ROW_STEPS;
  for (const [below, cells] of steps) if (px < below) return cells;
  const last = steps[steps.length - 1]!;
  return axis === 'h' ? last[1] + Math.floor((px - 40) / SPACE.COL_TAIL_PX) : last[1] + Math.floor((px - 24) / SPACE.ROW_TAIL_PX);
}
/** Columns between things side by side, for --sp-N. */
export const cols = (g: Gap): number => spaceCells(SP_PX[g], 'h');
/** Rows between things stacked, for --sp-N. */
export const rows = (g: Gap): number => spaceCells(SP_PX[g], 'v');

import type { RGBA } from '@opentui/core';

/**
 * The colour tiers. truecolor: 24-bit, the Hub's own values. ansi256: a 256-colour terminal: the same design drawn with
 * the fixed part of the 256 palette (16-255: the 6x6x6 cube and the grey ramp, the same on every xterm-like terminal),
 * the Hub paints its grounds as in truecolor. ansi16: the terminal's own 16 colours, which are the user's theme: the Hub
 * names slots (never RGB values) and leaves the grounds to the terminal. mono: no colour.
 */
export type ColourTier = 'truecolor' | 'ansi256' | 'ansi16' | 'mono';
export type ThemeMode = 'dark' | 'light';
export type Tone = 'neutral' | 'ok' | 'warn' | 'danger' | 'info';
/**
 * The colour roles. Grounds: `bg` (the page), `side` (the sidebar), `card` (bars, cards and what floats: menus,
 * dialogs, drawers), `raised` (a tag's plate), `selected` (the current row), `hover` (under the part the pointer is on, truecolor only: prim/Hover.ts). Text: `ink`, `muted`, `faint`, `blueText` (links), `accText` (the accent as
 * words or a mark), `ok` / `warn` / `danger`. Fills and what is written on them: `acc` + `accInk` (the one accent: the
 * primary action and the current nav item), `blue` + `blueInk` (the focused control), `danger` + `dangerInk`, `focus` + `bg`
 * (a focused control's words, a field's caret and its selected text). Lines: `line` (every border and rule: 3:1 or more
 * on every ground), `lineStrong` (a frame that must stand out, the scrollbar's thumb: 4.5:1 or more). The Hoody mark:
 * `markPlate` + `markCut`.
 */
export type Colour =
  | 'ink' | 'muted' | 'faint' | 'bg' | 'side' | 'card' | 'raised' | 'line' | 'lineStrong' | 'selected'
  | 'blue' | 'blueText' | 'blueInk' | 'acc' | 'accInk' | 'accText' | 'ok' | 'warn' | 'danger' | 'dangerInk' | 'focus'
  | 'markPlate' | 'markCut' | 'hover';
type Table = Readonly<Record<Colour, string>>;

/** token name in kit/tokens.css -> value: `dark` from its dark block (:root when that block does not restate the
 *  token), `light` from :root. Translucent web values (selected) are flattened over `bg` by hand. The lines are not the
 *  web's translucent card lines (1.3:1 here: a terminal has no shadow or fill step to show a card's edge, so its border
 *  is the only edge): `line` is the web's plate and field line (--hx-btn-line, --hx-field-line: "3:1 beside every
 *  surface"), `lineStrong` the next step that reaches 4.5:1 on every ground. */
export const TRUECOLOR: Readonly<Record<ThemeMode, Table>> = {
  dark: {
    ink: '#f1ecec', muted: '#bab4b4', faint: '#b0aaaa', bg: '#242121', side: '#1e1b1b', card: '#2d2a2a', raised: '#363232',
    line: '#868080', lineStrong: '#a39d9d', selected: '#363333', blue: '#2f5fff', blueText: '#89b5ff', blueInk: '#ffffff',
    acc: '#eeff22', accInk: '#101010', accText: '#eeff22', ok: '#8affcc', warn: '#ffd873', danger: '#ff9e8a', dangerInk: '#111111',
    focus: '#89b5ff', markPlate: '#eeff22', markCut: '#101010',
    // hover: the web's --hx-hover (white 5%) flattened over `bg`; a step above `bg` and `side`, a step under `selected`.
    hover: '#2f2c2c',
  },
  light: {
    // line: --hx-btn-line (#878383) one step darker: on the sidebar and on the rows picked or under the pointer the web's value is under 3:1.
    ink: '#101010', muted: '#575454', faint: '#636060', bg: '#f1f0f0', side: '#e7e5e5', card: '#ffffff', raised: '#ffffff',
    line: '#7f7b7b', lineStrong: '#5f5b5b', selected: '#e1e0e0', blue: '#0741ff', blueText: '#0741ff', blueInk: '#ffffff',
    // The accent is a fill in both themes; as words on a light ground it is its olive shade (yellow on white cannot be read).
    acc: '#eeff22', accInk: '#101010', accText: '#5b6300', ok: '#0e5a3a', warn: '#754500', danger: '#a82716', dangerInk: '#ffffff',
    focus: '#0741ff', markPlate: '#101010', markCut: '#eeff22',
    // hover: --hx-hover (ink 5%) flattened over `side`, the darker of the two grounds it lies on, so it shows on both; one step lighter, where `faint` reaches 4.5:1.
    hover: '#dddbdb',
  },
};
/** The CSS custom property a class style names -> the role it is drawn with (jsx/css-table.ts reads this; the test
 *  holds each to tokens.css, with the grounds and the accent besides). */
export const TOKEN_OF: Partial<Record<Colour, string>> = {
  ink: '--hx-ink', muted: '--hx-muted-text', faint: '--hx-faint', bg: '--hx-bg', blue: '--hx-blue', blueText: '--hx-blue-text',
  ok: '--hx-ok', warn: '--hx-warn-text', danger: '--hx-danger-text', focus: '--hx-focus',
};

/**
 * The 256-colour tier: each role is the fixed 256-palette entry nearest its truecolor value (16-231 the cube, 232-255
 * the greys; never 0-15, which are the user's theme), moved where the nearest entry missed a floor or its hue (light
 * blueText 20 and focus 26: 27 is 4.4:1 on the page, 26 is 4.2:1 on the current row, and 25 is a steel blue that sits
 * beside the green; light ok 22, a green, where the nearest entry, 23, is a teal; light warn 58: the nearest, 94, is
 * 4.1:1 under the pointer; light faint 240 and line 243, each one grey darker for the same row; dark card 236, a step above the page, whose
 * nearest entry it shares; dark raised and selected 237, a step above the card, and with them muted 250, faint 248,
 * line 245 and lineStrong 249). The test holds every pair to the truecolor floors.
 */
export const ANSI256: Readonly<Record<ThemeMode, Readonly<Record<Colour, number>>>> = {
  dark: {
    ink: 255, muted: 250, faint: 248, bg: 235, side: 234, card: 236, raised: 237, line: 245, lineStrong: 249, selected: 237,
    blue: 27, blueText: 111, blueInk: 231, acc: 226, accInk: 233, accText: 226, ok: 122, warn: 221, danger: 216, dangerInk: 233,
    focus: 111, markPlate: 226, markCut: 233, hover: 236,
  },
  light: {
    ink: 233, muted: 239, faint: 240, bg: 255, side: 254, card: 231, raised: 231, line: 243, lineStrong: 59, selected: 253,
    blue: 27, blueText: 20, blueInk: 231, acc: 226, accInk: 233, accText: 58, ok: 22, warn: 58, danger: 124, dangerInk: 231,
    focus: 26, markPlate: 233, markCut: 226, hover: 253,
  },
};
/** The RGB value of a 256-palette entry 16-255 (the xterm cube and grey ramp). */
export function hex256(n: number): string {
  let r: number, g: number, b: number;
  if (n >= 232) { r = g = b = 8 + 10 * (n - 232); } else {
    const lv = [0, 95, 135, 175, 215, 255];
    const i = n - 16;
    [r, g, b] = [lv[Math.floor(i / 36)]!, lv[Math.floor(i / 6) % 6]!, lv[i % 6]!];
  }
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

/**
 * The 16-colour tier names slots, never RGB values. An RGB value there was drawn as the NEAREST of the terminal's 16
 * (the engine's rule): on a themed palette that is any slot (a grey went to Tango's magenta, 1.9:1), and with no
 * palette answer the engine compares with VGA's 16, not xterm's. A slot keeps its meaning on every palette: 'fg' and
 * 'bg' are the terminal's own text and ground colours (SGR 39 / 49), 0-15 its palette. The grounds are the terminal's
 * own ('bg'): a palette's white or black slot is no safe plate (VS Code light's slot 7 is #555555, under black words).
 */
export type Slot = number | 'fg' | 'bg';
/** A terminal's answered colours: its 16 palette entries and its own text and ground, as '#rrggbb'. */
export interface TermPalette { slots: readonly string[]; fg: string; bg: string }
/** What a terminal did answer: its ground, and whichever palette entries and text colour came (null: no answer). */
export interface PartialPalette { slots: ReadonlyArray<string | null>; fg: string | null; bg: string }
/** xterm's default 16, the reference values a slot is drawn with where no palette is known (tests, the atlas). */
export const XTERM16: readonly string[] = [
  '#000000', '#cd0000', '#00cd00', '#cdcd00', '#0000ee', '#cd00cd', '#00cdcd', '#e5e5e5',
  '#7f7f7f', '#ff0000', '#00ff00', '#ffff00', '#5c5cff', '#ff00ff', '#00ffff', '#ffffff',
];
type WordRole = 'ink' | 'muted' | 'faint' | 'blueText' | 'accText' | 'ok' | 'warn' | 'danger' | 'line' | 'lineStrong';
type FillPair = readonly [fill: Colour, words: Colour];
/** Words and lines: candidate slots on the terminal's ground, best first; 'fg' (the terminal's own pair) closes each. */
export const ANSI16_WORDS: Readonly<Record<ThemeMode, Readonly<Record<WordRole, readonly Slot[]>>>> = {
  dark: {
    ink: ['fg'], muted: [8, 7, 'fg'], faint: [8, 7, 'fg'], blueText: [12, 14, 6, 'fg'], accText: [11, 3, 'fg'],
    ok: [10, 2, 'fg'], warn: [11, 3, 'fg'], danger: [9, 1, 'fg'], line: [8, 7, 'fg'], lineStrong: [8, 7, 'fg'],
  },
  light: {
    ink: ['fg'], muted: [8, 'fg'], faint: [8, 'fg'], blueText: [4, 12, 'fg'], accText: [3, 'fg'],
    ok: [2, 'fg'], warn: [3, 'fg'], danger: [1, 9, 'fg'], line: [8, 'fg'], lineStrong: [8, 'fg'],
  },
};
/** A fill and the words on it, chosen together: [fill slot, words slot] candidates, best first. */
export const ANSI16_FILLS: Readonly<Record<ThemeMode, ReadonlyArray<readonly [FillPair, ReadonlyArray<readonly [number, number]>]>>> = {
  dark: [
    [['focus', 'bg'], [[12, 0], [14, 0], [6, 0], [4, 15], [7, 0], [15, 0]]],
    [['acc', 'accInk'], [[11, 0], [3, 0], [7, 0], [15, 0]]],
    [['blue', 'blueInk'], [[4, 15], [12, 0], [6, 0], [14, 0], [7, 0]]],
    [['danger', 'dangerInk'], [[1, 15], [9, 0], [1, 0], [15, 0]]],
    [['markPlate', 'markCut'], [[11, 0], [3, 0], [15, 0]]],
  ],
  light: [
    [['focus', 'bg'], [[4, 15], [12, 15], [0, 15]]],
    [['acc', 'accInk'], [[11, 0], [3, 0], [7, 0]]],
    [['blue', 'blueInk'], [[4, 15], [12, 15], [0, 15]]],
    [['danger', 'dangerInk'], [[1, 15], [9, 15], [1, 0], [0, 15]]],
    [['markPlate', 'markCut'], [[0, 11], [0, 3], [0, 15]]],
  ],
};
/** Floors: words 4.5:1 on the terminal's ground, lines 3:1; words on a fill 4.5:1; the focus fill 3:1 off the ground. */
const FLOOR: Readonly<Record<WordRole, number>> = { ink: 4.5, muted: 4.5, faint: 4.5, blueText: 4.5, accText: 4.5, ok: 4.5, warn: 4.5, danger: 4.5, line: 3, lineStrong: 3 };
const EDGE: Partial<Record<Colour, number>> = { focus: 3 };
const DIM: ReadonlySet<WordRole> = new Set(['muted', 'faint']);

const lin = (v: number): number => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * lin(((n >> 16) & 255) / 255) + 0.7152 * lin(((n >> 8) & 255) / 255) + 0.0722 * lin((n & 255) / 255);
}
/** WCAG 2 contrast ratio of two '#rrggbb' colours. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const slotHex = (p: PartialPalette, s: Slot): string | null => (s === 'fg' ? p.fg : s === 'bg' ? p.bg : p.slots[s] ?? null);

/** A 16-colour table: a role's slot as words or a line (`ink`, `danger`, ...), and as a fill under words
 *  (`fill:danger`, `fill:focus`, ...) where the two differ: a solid danger button's plate is not the slot its word is. */
export type Ansi16Table = Readonly<Record<Colour | `fill:${Colour}`, Slot>>;
/** The 16-colour table for a terminal whose palette is known: per role, the first candidate that reaches its floor
 *  there (a dim role also never reads stronger than ink: Solarized's slot 8 is its own ground, its slot 7 outshines
 *  its text); per fill, the first pair whose words reach 4.5:1. Grounds are the terminal's own. An entry the terminal
 *  did not answer is never chosen (nothing is known of it): the next candidate is, and a fill none of whose pairs is
 *  known keeps the no-answer table's pair. */
export function pickAnsi16(theme: ThemeMode, p: PartialPalette): Ansi16Table {
  const t: Record<string, Slot> = { side: 'bg', card: 'bg', raised: 'bg', selected: 'bg', hover: 'bg' };
  const ink = p.fg === null ? null : contrast(p.fg, p.bg);
  for (const [role, cands] of Object.entries(ANSI16_WORDS[theme]) as [WordRole, readonly Slot[]][]) {
    const good = (s: Slot): boolean => {
      const hex = slotHex(p, s);
      // The terminal's own text colour, unanswered: its own pair is the one thing that reads on any terminal.
      if (hex === null) return s === 'fg';
      const r = contrast(hex, p.bg);
      return r >= FLOOR[role] && !(DIM.has(role) && s !== 'fg' && ink !== null && r > ink * 1.05);
    };
    t[role] = cands.find(good) ?? cands[cands.length - 1]!;
  }
  const fixed = ANSI16_STATIC[theme];
  for (const [[fill, words], cands] of ANSI16_FILLS[theme]) {
    const ratio = ([f, w]: readonly [number, number]): number | null => { const [a, b] = [slotHex(p, w), slotHex(p, f)]; return a === null || b === null ? null : contrast(a, b); };
    const good = cands.filter((c) => (ratio(c) ?? 0) >= 4.5 && contrast(slotHex(p, c[0])!, p.bg) >= (EDGE[fill] ?? 1));
    const [f, w] = good[0]
      ?? (cands.some((c) => ratio(c) === null) ? [fixed[`fill:${fill}`], fixed[words]] : [...cands].sort((a, b) => ratio(b)! - ratio(a)!)[0]!);
    t[`fill:${fill}`] = f; t[words] = w;
  }
  // A fill role drawn as a line or a mark on the ground (a focus ring, a blue or accent border) is its words shade.
  Object.assign(t, { blue: t.blueText, focus: t.blueText, acc: t.accText, markPlate: t.accText });
  return withFills(theme, t);
}
/** Every role gets a fill slot: the pair's where one was chosen; the grounds are the terminal's own (49); ink as a
 *  plate (inverse words) is the palette's light grey on dark, its black on light; any other role fills with its slot. */
function withFills(theme: ThemeMode, t: Record<string, Slot>): Ansi16Table {
  const out: Record<string, Slot> = { ...t };
  for (const g of ['bg', 'side', 'card', 'raised', 'selected', 'hover']) out[`fill:${g}`] = 'bg';
  out['fill:ink'] = theme === 'dark' ? 7 : 0;
  for (const k of Object.keys(t)) {
    const v = t[k]!;
    if (!k.startsWith('fill:') && out[`fill:${k}`] === undefined) out[`fill:${k}`] = v === 'fg' ? out['fill:ink']! : v;
  }
  return out as Ansi16Table;
}
/** The table when the terminal does not answer the palette question: the first candidate that reaches its floor on
 *  every stock palette such a terminal runs (xterm, the engine's VGA guess, Windows Campbell; macOS Terminal names 256
 *  colours and draws that tier); themed
 *  palettes come with terminals that answer (tokens.ansi16.term.test.ts derives this table from them). */
export const ANSI16_STATIC: Readonly<Record<ThemeMode, Ansi16Table>> = {
  dark: withFills('dark', {
    ink: 'fg', muted: 7, faint: 7, bg: 0, side: 'bg', card: 'bg', raised: 'bg', line: 8, lineStrong: 8, selected: 'bg',
    blue: 14, blueText: 14, blueInk: 15, acc: 11, accInk: 0, accText: 11, ok: 10, warn: 11, danger: 9, dangerInk: 15,
    focus: 14, markPlate: 11, markCut: 0, hover: 'bg',
    'fill:focus': 14, 'fill:acc': 11, 'fill:blue': 4, 'fill:danger': 1, 'fill:markPlate': 11,
  }),
  light: withFills('light', {
    ink: 'fg', muted: 'fg', faint: 'fg', bg: 15, side: 'bg', card: 'bg', raised: 'bg', line: 8, lineStrong: 8, selected: 'bg',
    blue: 4, blueText: 4, blueInk: 15, acc: 'fg', accInk: 0, accText: 'fg', ok: 'fg', warn: 'fg', danger: 1, dangerInk: 15,
    focus: 4, markPlate: 'fg', markCut: 11, hover: 'bg',
    'fill:focus': 4, 'fill:acc': 11, 'fill:blue': 4, 'fill:danger': 1, 'fill:markPlate': 0,
  }),
};
let answered: Partial<Record<ThemeMode, Ansi16Table>> = {};
/** The terminal's answered palette (app/run.ts, before the first frame), or null: the static table. */
export function setTermPalette(p: PartialPalette | null): void {
  answered = p ? { dark: pickAnsi16('dark', p), light: pickAnsi16('light', p) } : {};
}
/** The slot a role takes on the 16-colour tier now, as words (default) or as a fill. */
export const ansi16Slot = (c: Colour, as: 'words' | 'fill' = 'words'): Slot => (answered[mode] ?? ANSI16_STATIC[mode])[as === 'fill' ? (`fill:${c}` as const) : c];

/** A drawable colour: '#rrggbb', or the engine's colour (a palette slot, the terminal's own text or ground). */
export type Paint = string | RGBA;
type PaintMaker = (s: Slot | number, ref: string) => Paint;
// Until prim/otui.ts hands in the engine's maker (build-time scripts, plain unit tests), slots draw as their reference.
let paintOf: PaintMaker = (_s, ref) => ref;
/** prim/otui.ts: the engine's colour for a 16-palette slot, a 256 index, or the terminal's own fg/bg. */
export function setPaint(f: PaintMaker): void { paintOf = f; }
let tier: ColourTier = 'truecolor';
/** Returns the active terminal colour capability. */
export const colourTier = (): ColourTier => tier;
/** Sets the terminal colour capability for rendering. */
export function setColourTier(t: ColourTier): void { tier = t; }
let mode: ThemeMode = 'dark';
/** Reads the current terminal theme mode. */
export const themeMode = (): ThemeMode => mode;
/** Set once per mount, before its first frame (app/run.ts): drawn components read the table as they render. */
export function setThemeMode(m: ThemeMode): void { mode = m; }
/**
 * The theme a terminal's environment names, or null when it says nothing: COLORFGBG ("fg;bg", set by rxvt, Konsole and
 * others) with a light background slot: 7 (white) or 15 (bright white), the only slots that are a light ground in
 * every palette. The bright colours 9-14 are not grounds anyone runs a terminal on, so they read as dark. Asked only
 * when the terminal did not answer for itself.
 */
export function themeFromEnv(env: Readonly<Record<string, string | undefined>>): ThemeMode | null {
  const m = /^\d{1,2};(?:\w+;)?(\d{1,2})$/.exec(env.COLORFGBG ?? '');
  if (!m) return null;
  const slot = Number(m[1]);
  return slot === 7 || slot === 15 ? 'light' : 'dark';
}
const TIERS: readonly ColourTier[] = ['truecolor', 'ansi256', 'ansi16', 'mono'];
/**
 * The tier a terminal's environment asks for. Decided here, never left to the engine: it draws truecolor whatever TERM
 * says, and treats NO_COLOR as "use the 256 palette" (measured on OpenTUI 0.8.4). A terminal that names 256 colours
 * (TERM xterm-256color, screen-256color, tmux-256color: also every ssh session, which does not pass COLORTERM on) gets
 * the 256 tier: the Hub's own design on the palette's fixed part, instead of the user's 16.
 */
export function tierFromEnv(env: Readonly<Record<string, string | undefined>>): ColourTier {
  if ((env.NO_COLOR ?? '') !== '' || env.TERM === 'dumb') return 'mono';
  if (TIERS.includes(env.HUB_TERM_COLOUR as ColourTier)) return env.HUB_TERM_COLOUR as ColourTier;
  if (env.COLORTERM === 'truecolor' || env.COLORTERM === '24bit' || /-(direct|truecolor)$/.test(env.TERM ?? '')) return 'truecolor';
  if (/-256colou?r$/.test(env.TERM ?? '')) return 'ansi256';
  return 'ansi16';
}

/** The Hub paints its own grounds (and hover) only where every pair on them is known: truecolor and the fixed 256. */
export const paintsGround = (): boolean => tier === 'truecolor' || tier === 'ansi256';
/** A reference '#rrggbb' for a role at the current tier (what a blend or a test reads; never drawn on the 16 tier). */
export function colourHex(c: Colour, as: 'words' | 'fill' = 'words'): string {
  if (tier === 'ansi256') return hex256(ANSI256[mode][c]);
  if (tier === 'ansi16') {
    const s = ansi16Slot(c, as);
    return s === 'fg' ? (mode === 'dark' ? XTERM16[7]! : XTERM16[0]!) : s === 'bg' ? (mode === 'dark' ? XTERM16[0]! : XTERM16[15]!) : XTERM16[s]!;
  }
  return TRUECOLOR[mode][c];
}
/** The colour to draw with at the current tier and theme; undefined (the terminal's own colour) in mono. */
export function colour(c: Colour | undefined): Paint | undefined {
  if (c === undefined || tier === 'mono') return undefined;
  if (tier === 'truecolor') return TRUECOLOR[mode][c];
  if (tier === 'ansi256') { const n = ANSI256[mode][c]; return paintOf(n, hex256(n)); }
  return paintOf(ansi16Slot(c), colourHex(c));
}
/** The colour to paint a role as a GROUND under words (a Text's or a Box's bg, a field's selection, a panel). The same
 *  value as colour() except on the 16-colour tier, where a fill's slot is chosen with the words on it. */
export function fill(c: Colour | undefined): Paint | undefined {
  if (c === undefined || tier === 'mono') return undefined;
  if (tier !== 'ansi16') return colour(c);
  return paintOf(ansi16Slot(c, 'fill'), colourHex(c, 'fill'));
}
/** The colour of words and marks: the accent fill named as a text colour is drawn in its text shade. */
export const textColour = (c: Colour | undefined): Paint | undefined => colour(c === 'acc' ? 'accText' : c);
/** The colour of words that name none: ink wherever the Hub draws colour (in the 16-colour tier ink is the terminal's
 *  own text colour), so they never take the engine's fixed white; undefined in mono. */
export const plainInk = (): Paint | undefined => colour('ink');
/**
 * A ground the Hub paints itself (the page, the sidebar): in truecolor and 256, where every pair on it is known. The
 * 16-colour tier keeps the terminal's own background there (its palette is the user's), mono paints nothing.
 */
export const ground = (c: Colour): Colour | undefined => (paintsGround() ? c : undefined);
/** True for the engine's "terminal's own colour" (SGR 39 / 49): an inverse over it must stay the real attribute. */
export const isTermDefault = (p: Paint | undefined): boolean => typeof p === 'object' && p !== null && (p as { intent?: string }).intent === 'default';
export const TONE_COLOUR: Readonly<Record<Tone, Colour>> = { neutral: 'muted', ok: 'ok', warn: 'warn', danger: 'danger', info: 'blueText' };
/** A mark that carries a tone without colour (mono must still read). */
export const TONE_MARK: Readonly<Record<Tone, string>> = { neutral: '·', ok: '✓', warn: '!', danger: '✗', info: 'i' };
