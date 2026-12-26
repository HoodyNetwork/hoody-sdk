// The colour roles (prim/tokens.ts), both themes, every tier.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Every text role reads on every ground the Hub paints, 4.5:1 or better, dark and light | 'truecolor <theme>: every text role on every ground' |
// | 2 | What is written on a fill reads on it, 4.5:1 or better | 'truecolor <theme>: words on fills' |
// | 3 | Every border and rule reads on every ground, 3:1 or better; a strong line 4.5:1; the scrollbar thumb 4.5:1 on its track | 'truecolor <theme>: lines' |
// | 4 | A role moved to a failing pair fails the check (the check is not vacuous) | 'a failing pair is caught' |
// | 5 | The exact roles are the values of kit/tokens.css, each theme from its own block | 'held to tokens.css <theme>' |
// | 6 | 256 colours: only the fixed entries 16-255, and every pair of 1-3 holds there too | 'ansi256 <theme>' |
// | 7 | The accent named as a text colour is drawn in its text shade; fills keep the accent | 'accent as words' |
// | 8 | Grounds are painted in truecolor and 256 only; words that name no colour are ink on every colour tier; mono names no colour at all | 'ground', 'mono' |
// | 9 | The theme and tier a terminal's environment names | 'themeFromEnv', 'tierFromEnv' |
// The 16-colour tier (slots, the adaptive pick) is tokens.ansi16.term.test.ts.
import { afterEach, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { ANSI256, TOKEN_OF, TRUECOLOR, colour, colourHex, contrast, ground, hex256, plainInk, setColourTier, setThemeMode, textColour, themeFromEnv, tierFromEnv, type Colour, type ThemeMode } from './tokens';

afterEach(() => { setColourTier('truecolor'); setThemeMode('dark'); });

/** Roles drawn as words or marks. */
export const TEXT: readonly Colour[] = ['ink', 'muted', 'faint', 'blueText', 'accText', 'ok', 'warn', 'danger'];
/** Grounds words stand on. */
export const GROUNDS: readonly Colour[] = ['bg', 'side', 'card', 'raised', 'selected', 'hover'];
/** [words, fill]: the primary action, the focused control (both forms; `bg` on `focus` is also a field's selected
 *  text), a solid danger button, inverse words, the mark. */
export const ON_FILL: ReadonlyArray<readonly [Colour, Colour]> = [['accInk', 'acc'], ['blueInk', 'blue'], ['bg', 'focus'], ['dangerInk', 'danger'], ['bg', 'ink'], ['markCut', 'markPlate']];
const THEMES: readonly ThemeMode[] = ['dark', 'light'];
type Tab = Readonly<Record<Colour, string>>;

/** Pairs of `table` under `min`, as "words on ground = ratio". */
function failing(table: Tab, pairs: ReadonlyArray<readonly [Colour, Colour]>, min: number): string[] {
  return pairs.filter(([a, g]) => contrast(table[a], table[g]) < min).map(([a, g]) => `${a} on ${g} = ${contrast(table[a], table[g]).toFixed(2)}`);
}
const TEXT_ON_GROUND = TEXT.flatMap((a) => GROUNDS.map((g) => [a, g] as const));
const LINES_ON_GROUND = GROUNDS.map((g) => ['line', g] as const);
const STRONG_ON_GROUND = GROUNDS.map((g) => ['lineStrong', g] as const);
/** The scrollbar (prim/Scroll.ts): the thumb on its track. */
const THUMB: ReadonlyArray<readonly [Colour, Colour]> = [['lineStrong', 'selected']];
function allPairs(t: Tab): string[] {
  return [...failing(t, TEXT_ON_GROUND, 4.5), ...failing(t, ON_FILL, 4.5), ...failing(t, LINES_ON_GROUND, 3), ...failing(t, STRONG_ON_GROUND, 4.5), ...failing(t, THUMB, 4.5)];
}
const table256 = (theme: ThemeMode): Tab => Object.fromEntries(Object.entries(ANSI256[theme]).map(([k, n]) => [k, hex256(n)])) as Tab;

for (const theme of THEMES) {
  test(`truecolor ${theme}: every text role on every ground`, () => {
    expect(failing(TRUECOLOR[theme], TEXT_ON_GROUND, 4.5)).toEqual([]);
  });
  test(`truecolor ${theme}: words on fills`, () => {
    expect(failing(TRUECOLOR[theme], ON_FILL, 4.5)).toEqual([]);
  });
  test(`truecolor ${theme}: lines`, () => {
    expect(failing(TRUECOLOR[theme], LINES_ON_GROUND, 3)).toEqual([]);
    expect(failing(TRUECOLOR[theme], STRONG_ON_GROUND, 4.5)).toEqual([]);
    expect(failing(TRUECOLOR[theme], THUMB, 4.5)).toEqual([]);
  });
  test(`ansi256 ${theme}`, () => {
    // Never 0-15: those are the user's theme, not fixed values.
    expect(Object.entries(ANSI256[theme]).filter(([, n]) => n < 16 || n > 255)).toEqual([]);
    expect(allPairs(table256(theme))).toEqual([]);
  });
  test(`held to tokens.css ${theme}`, () => {
    const css = fs.readFileSync(path.join(import.meta.dir, '../../kit/tokens.css'), 'utf8');
    const at = css.indexOf(':root[data-hx-theme="dark"]');
    expect(at).toBeGreaterThan(0);
    const root = css.slice(0, at);
    const dark = css.slice(at, css.indexOf('\n}', at));
    const raw = (block: string, name: string): string | undefined => new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1]?.trim();
    const read = (name: string): string | undefined => {
      let v = (theme === 'dark' ? raw(dark, name) : undefined) ?? raw(root, name);
      const ref = /^var\((--[\w-]+)\)$/.exec(v ?? '');
      if (ref) v = read(ref[1]!);
      const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(v ?? '');
      return short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toLowerCase() : v?.toLowerCase();
    };
    // TOKEN_OF (what class styles name), the grounds and the accent, and the line: the web's plate and field line.
    const held: Partial<Record<Colour, string>> = { ...TOKEN_OF, side: '--hx-sidebar', card: '--hx-card', raised: '--hx-raised', acc: '--hx-acc', accInk: '--hx-acc-ink', line: '--hx-btn-line' };
    // The light line is the terminal's own: the web's misses 3:1 on the sidebar, where the web draws no such line. Once it reaches
    // it on every ground, hold the light line to it as well.
    if (theme === 'light') {
      expect(failing({ ...TRUECOLOR.light, line: read('--hx-btn-line')! }, LINES_ON_GROUND, 3).length).toBeGreaterThan(0);
      delete held.line;
    }
    const off = Object.entries(held).filter(([role, token]) => read(token!) !== TRUECOLOR[theme][role as Colour])
      .map(([role, token]) => `${role}: tokens.ts ${TRUECOLOR[theme][role as Colour]}, ${token} is ${read(token!)} (set tokens.ts TRUECOLOR.${theme}.${role} to it; the pair tests then judge it)`);
    expect(off).toEqual([]);
  });
}

test('a failing pair is caught', () => {
  // The web's muted FILL grey as words on the light page: 3.3:1 there (tokens.css says so), never text.
  const bad = { ...TRUECOLOR.light, muted: '#848484' };
  expect(failing(bad, TEXT_ON_GROUND, 4.5).some((l) => l.startsWith('muted on bg'))).toBe(true);
  // The accent yellow as words on a light ground.
  expect(failing({ ...TRUECOLOR.light, accText: TRUECOLOR.light.acc }, TEXT_ON_GROUND, 4.5).length).toBe(GROUNDS.length);
  // White on the dark theme's danger fill (what a solid danger button drew before `dangerInk`).
  expect(failing({ ...TRUECOLOR.dark, dangerInk: '#ffffff' }, ON_FILL, 4.5)).toEqual(['dangerInk on danger = 2.00']);
  // The web's translucent card line flattened (what the terminal drew before): 1.32:1 on the dark page.
  expect(failing({ ...TRUECOLOR.dark, line: '#393535' }, LINES_ON_GROUND, 3)).toContain('line on bg = 1.32');
  // The old scrollbar: the strong line on a `line` track.
  expect(failing({ ...TRUECOLOR.dark, lineStrong: '#4a4a4b', selected: '#2a2a2b' }, THUMB, 4.5)).toEqual(['lineStrong on selected = 1.62']);
  // The nearest 256 entry to the light blue (27) misses the floor on the page: why the table says 26.
  expect(contrast(hex256(27), hex256(ANSI256.light.bg))).toBeLessThan(4.5);
});

test('accent as words', () => {
  for (const theme of THEMES) {
    setThemeMode(theme);
    expect(textColour('acc')).toBe(TRUECOLOR[theme].accText);
    expect(colour('acc')).toBe(TRUECOLOR[theme].acc);
    expect(textColour('muted')).toBe(TRUECOLOR[theme].muted);
  }
  expect(textColour(undefined)).toBeUndefined();
});

test('ground', () => {
  expect(ground('bg')).toBe('bg');
  expect(plainInk()).toBe(TRUECOLOR.dark.ink);
  setColourTier('ansi256');
  expect(ground('bg')).toBe('bg');
  expect(colourHex('ink')).toBe(hex256(ANSI256.dark.ink));
  expect(plainInk()).toBeDefined();
  setColourTier('ansi16');
  expect(ground('bg')).toBeUndefined();
  // Words that name no colour are the terminal's own text colour here, never the engine's fixed white (SGR 97).
  expect(plainInk()).toBeDefined();
  setColourTier('mono');
  expect(ground('side')).toBeUndefined();
  expect(plainInk()).toBeUndefined();
});

test('mono', () => {
  setColourTier('mono');
  for (const theme of THEMES) {
    setThemeMode(theme);
    for (const c of Object.keys(TRUECOLOR.dark) as Colour[]) { expect(colour(c)).toBeUndefined(); expect(textColour(c)).toBeUndefined(); }
  }
});

test('themeFromEnv', () => {
  expect(themeFromEnv({})).toBeNull();
  expect(themeFromEnv({ COLORFGBG: '15;0' })).toBe('dark');
  expect(themeFromEnv({ COLORFGBG: '0;15' })).toBe('light');
  expect(themeFromEnv({ COLORFGBG: '0;default;15' })).toBe('light');
  expect(themeFromEnv({ COLORFGBG: '7;8' })).toBe('dark');
  expect(themeFromEnv({ COLORFGBG: '0;7' })).toBe('light');
  // Only 7 and 15 are light grounds; the bright colours 9-14 are not.
  for (const slot of [8, 9, 11, 14]) expect(themeFromEnv({ COLORFGBG: `0;${slot}` })).toBe('dark');
  expect(themeFromEnv({ COLORFGBG: 'nonsense' })).toBeNull();
  expect(themeFromEnv({ COLORFGBG: '0;' })).toBeNull();
});

test('tierFromEnv', () => {
  expect(tierFromEnv({ COLORTERM: 'truecolor', TERM: 'xterm-256color' })).toBe('truecolor');
  // A 256-colour terminal (and every ssh session, which does not pass COLORTERM on) gets the 256 tier.
  expect(tierFromEnv({ TERM: 'xterm-256color' })).toBe('ansi256');
  expect(tierFromEnv({ TERM: 'tmux-256color' })).toBe('ansi256');
  expect(tierFromEnv({ TERM: 'xterm' })).toBe('ansi16');
  expect(tierFromEnv({ TERM: 'linux' })).toBe('ansi16');
  expect(tierFromEnv({ TERM: 'xterm-256color', HUB_TERM_COLOUR: 'ansi16' })).toBe('ansi16');
  expect(tierFromEnv({ TERM: 'xterm', HUB_TERM_COLOUR: 'ansi256' })).toBe('ansi256');
  expect(tierFromEnv({ TERM: 'xterm-256color', NO_COLOR: '1' })).toBe('mono');
});
