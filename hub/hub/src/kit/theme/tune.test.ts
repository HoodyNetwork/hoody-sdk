// @vitest-environment node
// The sliders of the look Objects (tune.ts): every position is judged as a shipped look is (rules.ts lookProblems, the
// look's own named shortfalls and nothing else excused), in light and in dark, over a grid of all six sliders.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT, tokenMap, type Mode } from '../../app/conformance/lookTokens';
import { colour, deltaE, oklch, ratio } from './colour';
import { rgbOf } from './lab';
import * as R from './rules';
import { DEFAULTS, made, mainColour, sameTune, TEAL, tuneCss, tuneOf, tuneTokens, type Tune } from './tune';

const MODES: readonly Mode[] = ['light', 'dark'];
const BASE = { light: tokenMap('objects', 'light'), dark: tokenMap('objects', 'dark') };
const HOODY = { light: tokenMap(DEFAULT, 'light'), dark: tokenMap(DEFAULT, 'dark') };
const drawn = (t: Tune, mode: Mode) => new Map([...BASE[mode], ...tuneTokens(t, mode)]);
const problems = (t: Tune, mode: Mode) => {
  const map = drawn(t, mode);
  return R.lookProblems(map, mode, HOODY[mode]).filter((p) => !R.excused(`objects/${mode}`, map, p));
};

const HUES = Array.from({ length: 12 }, (_, i) => i * 30);
const GROUND: Tune[] = HUES.flatMap((ground) => [0, 12, 50, 100].flatMap((tint) => [0, 50, 100].flatMap((contrast) => [0, 50, 100].map((night) => ({ ...TEAL, ground, tint, contrast, night })))));
const MAIN: Tune[] = Array.from({ length: 24 }, (_, i) => i * 15).flatMap((main) => [0, 50, 100].flatMap((strength) => [0, 100].flatMap((contrast) => [0, 100].flatMap((night) => [0, 100].map((tint) => ({ ...TEAL, ground: (main + 180) % 360, tint, main, strength, contrast, night }))))));

/** The brightness by day: every step of it on pure gray and on today's ground, and a coarse grid with the other sliders. */
const BRIGHT: Tune[] = [
  ...[0, TEAL.tint].flatMap((tint) => Array.from({ length: 101 }, (_, day) => ({ ...TEAL, tint, day }))),
  ...HUES.flatMap((ground) => [0, 25, 60, 100].flatMap((tint) => [0, 50, 100].flatMap((contrast) => [0, 12, 25, 38, 45, 60, 75, 100].map((day) => ({ ...TEAL, ground, tint, contrast, day }))))),
  ...HUES.flatMap((main) => [0, 50, 100].flatMap((strength) => [0, 100].flatMap((contrast) => [0, 30, 100].map((day) => ({ ...TEAL, ground: (main + 180) % 360, tint: 100, main, strength, contrast, day }))))),
];

/** Every failing pair once, with how often and the first position it fails at. */
function sum(list: readonly Tune[], mode: Mode): string[] {
  const seen = new Map<string, { n: number; first: string }>();
  for (const t of list)
    for (const p of problems(t, mode)) {
      const k = R.pairOf(p);
      const was = seen.get(k);
      if (was) was.n++;
      else seen.set(k, { n: 1, first: `${p} at ${JSON.stringify(t)}` });
    }
  return [...seen.values()].map((x) => `${x.n}x ${x.first}`);
}

/** Throws the whole list in one line, so a report that shows only the first line of an error names every pair. */
const none = (list: string[]) => {
  if (list.length > 0) throw new Error(`${list.length} pairs: ${list.map((x) => x.replace(/"(\w)\w*":/g, '$1')).join(' ; ')}`);
};
/** A grid judges hundreds of whole themes, which takes many seconds on a busy computer. */
const LONG = 180_000;
describe('every position of every slider reads', () => {
  for (const mode of MODES) {
    it(`the default, ${mode}`, () => none(sum([DEFAULTS[mode]], mode)));
    it(`the ground's sliders, ${mode} (${GROUND.length} positions)`, () => none(sum(GROUND, mode)), LONG);
    it(`the main color's sliders, ${mode} (${MAIN.length} positions)`, () => none(sum(MAIN, mode)), LONG);
  }
  it(`the brightness by day (${BRIGHT.length} positions)`, () => none(sum(BRIGHT, 'light')), LONG);
});

describe('the sliders', () => {
  it('the look\'s stylesheet has the default\'s colors, all of them', () => {
    const off: string[] = [];
    // `--deck-foot` falls back to the table head's gray, which it is here, and `--window-line` stands in kit/skins.css with
    // the other windows' lines. Shadows are compared as text.
    expect(readFileSync(join(import.meta.dirname, '../skins.css'), 'utf8')).toContain(`[data-hx-theme="light"][data-hx-skin="objects"] { --window-line: ${made(DEFAULTS.light, 'light').get('--window-line')}; }`);
    for (const mode of MODES)
      for (const [name, value] of made(DEFAULTS[mode], mode)) {
        if (name === '--window-line') continue;
        if (name === '--deck-foot') { if (deltaE(rgbOf(value), colour(BASE[mode], '--hx-table-head-bg')) > 0.001) off.push(`${mode} ${name}`); continue; }
        const text = !/^(#[0-9a-f]+|rgb\([^)]*\))$/.test(value);
        const same = text ? BASE[mode].get(name) === value : String(colour(BASE[mode], name)) === String(colour(new Map([[name, value]]), name));
        if (!same) off.push(`${mode} ${name}: ${BASE[mode].get(name)} in the stylesheet, ${value} made`);
      }
    none(off);
  });
  it('own colors name every token any of them can write, so nothing of the default shows through', () => {
    for (const mode of MODES) {
      const all = new Set(tuneTokens(TEAL, mode).keys());
      for (const t of [...GROUND, ...MAIN]) for (const n of made(t, mode).keys()) expect(all.has(n), `${mode} ${n}`).toBe(true);
    }
  }, LONG);
  it('the default writes nothing, and a step beside Teal changes no color a person would notice', () => {
    for (const mode of MODES) expect(tuneTokens(DEFAULTS[mode], mode).size).toBe(0);
    expect(tuneCss(TEAL)).toContain('--hx-bg: #f4f7f8;');
    const off: string[] = [];
    for (const mode of MODES)
      for (const [name] of tuneTokens({ ...TEAL, strength: TEAL.strength - 1 }, mode)) {
        const [a, b] = [drawn(TEAL, mode), drawn({ ...TEAL, strength: TEAL.strength - 1 }, mode)];
        if (name === '--here-edge' || name === '--window-line' || name === '--link-line' || name === '--deck-foot' || name.startsWith('--sh-')) continue;
        const far = deltaE(colour(a, name), colour(b, name));
        if (far >= 0.022) off.push(`${mode} ${name} ${far.toFixed(4)}`);
      }
    none(off);
  });
  it('with none of its color the ground is pure gray at every brightness', () => {
    const grounds = ['--hx-bg', '--strip-bg', '--card-head', '--hx-fill', '--hx-sec-bg', '--hx-table-head-bg', '--menu-hover', '--menu-line', '--menu-sep', '--hx-btn-line', '--hx-faint', '--hx-field-line'];
    for (const day of [0, 25, 50, 75, 100]) for (const n of grounds) expect(tuneTokens({ ...TEAL, tint: 0, day }, 'light').get(n), `${n} at ${day}`).toMatch(/^#(..)\1\1$/);
  });
  it('the brightness moves page, strip and heads together, one way, and keeps their order', () => {
    const at = (day: number) => ['--hx-bg', '--card-head', '--strip-bg'].map((n) => oklch(rgbOf(tuneTokens({ ...TEAL, tint: 0, day }, 'light').get(n)!))[0]);
    for (let day = 0; day < 100; day += 10) {
      const [a, b] = [at(day), at(day + 10)];
      a.forEach((x, i) => expect(b[i], `${i} from ${day}`).toBeGreaterThan(x));
      expect(a[0]! > a[1]! && a[1]! > a[2]!, `order at ${day}`).toBe(true);
    }
  });
  it('cards and fields stay white by day', () => {
    for (const t of [...GROUND, ...BRIGHT])expect([...tuneTokens(t, 'light').keys()]).not.toContain('--hx-card');
  });
  it('never writes the yellow, a state fill or a dot of a state', () => {
    for (const mode of MODES) for (const t of [...GROUND, ...MAIN]) for (const n of tuneTokens(t, mode).keys()) expect(n).not.toMatch(/acc|brand-yellow|-fill$(?<!muted-fill)(?<!hx-fill)(?<!night-fill)|sign-(?!edge)|-t$/);
  });
  it('a main color near a state\'s hue is a quiet tone', () => {
    for (const mode of MODES) for (let main = 0; main < 360; main += 5) if (main <= 185 || main >= 352) expect(oklch(rgbOf(mainColour({ main, strength: 100 }, mode)))[1], `${mode} ${main}`).toBeLessThan(R.GREY_CHROMA);
  });
  it('moves the main color all the way round: no dead part', () => {
    for (let main = 0; main < 360; main += 15) expect(ratio(rgbOf(mainColour({ main, strength: 100 }, 'light')), rgbOf('#ffffff'))).toBeGreaterThan(4.5);
    for (let main = 0; main < 360; main += 15) expect(mainColour({ main, strength: 80 }, 'light')).not.toBe(mainColour({ main: (main + 15) % 360, strength: 80 }, 'light'));
  });
  it('reads a stored value only when it is whole', () => {
    expect(tuneOf(JSON.parse(JSON.stringify(TEAL)))).toEqual(TEAL);
    const { day, ...older } = TEAL;
    expect(tuneOf(older)).toEqual({ ...older, day });
    for (const bad of [{ ...TEAL, day: 101 }, null, 'x', {}, { ...TEAL, ground: 360 }, { ...TEAL, tint: 1.5 }, { ...TEAL, night: '5' }]) expect(tuneOf(bad)).toBeNull();
    expect(sameTune(TEAL, { ...TEAL })).toBe(true);
  });
});
