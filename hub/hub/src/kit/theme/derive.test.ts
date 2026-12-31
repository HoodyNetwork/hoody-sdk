// @vitest-environment node
// derive() (kit/theme/derive.ts): Hoody's own seeds give Hoody's derived tokens back exactly (each colour's channels and
// alpha, everything else as text) and keep every verdict of Hoody's own map; for any valid seed set it writes exactly the derived class, never a kept
// or following token and never the shell's frame, and every value is in the closed grammar of its token; a seed that is
// not exactly a schema value throws before anything is made. The shipped looks read back as valid seed sets, and
// a proposal is made whole as decided (a missing dark half from Hoody dark's lightness and the proposal's hue).
import { describe, expect, it } from 'vitest';
import { DEFAULT, LOOK_NAMES, tokenMap } from '../../app/conformance/lookTokens';
import { seedsOf } from './b0';
import { DERIVED, FOLLOWS, KEPT } from './classes';
import { colourOf, oklch } from './colour';
import { FLAT_SHADOW, HOODY_SEEDS, NO_EFFECT_YET, SHADOWS, completeProposal, derive, type Mode } from './derive';
import { KEPT_GEOMETRY } from './geometry';
import { alphaPercent, colourText, rgbOf } from './lab';
import { FACE_STACKS } from './recipes';
import { lineProblems, lookProblems, madeProblems } from './rules';
import {
  CORNERS, DENSITIES, DEPTHS, FACES, HEADER_GROUNDS, LINE_WEIGHTS, MOTIONS, NAV_PICKS, RADIUS, ROLES, SCALES, readSeeds, writeSeeds, type Colours, type ProposalSeeds,
  type ThemeSeeds,
} from './schema';

const MODES: readonly Mode[] = ['light', 'dark'];
const ALL_DERIVED: readonly string[] = Object.values(DERIVED).flat().sort();
const NOT_DERIVED = new Set<string>([...Object.values(FOLLOWS).flat(), ...Object.values(KEPT).flat(), ...KEPT_GEOMETRY]);

/** A small seeded generator, so a failure names its case. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length)]!;
const hexColour = (r: () => number) => `#${Array.from({ length: 3 }, () => Math.floor(r() * 256).toString(16).padStart(2, '0')).join('')}`;
const colours = (r: () => number): Colours => Object.fromEntries(ROLES.map((role) => [role, hexColour(r)])) as Colours;
/** Any seed set the schema allows. */
const randomSeeds = (r: () => number): ThemeSeeds => ({
  v: 1,
  colours: { light: colours(r), dark: colours(r) },
  shape: { corner: pick(r, CORNERS), radius: RADIUS.least + Math.floor(r() * (RADIUS.most - RADIUS.least + 1)), lineWeight: pick(r, LINE_WEIGHTS) },
  type: { scale: pick(r, SCALES), head: pick(r, FACES), text: pick(r, FACES) },
  density: pick(r, DENSITIES),
  motion: pick(r, MOTIONS),
  depth: pick(r, DEPTHS),
  layout: { navPick: pick(r, NAV_PICKS), headerGround: pick(r, HEADER_GROUNDS) },
});

const COLOUR_GROUPS = new Set<string>(['grounds', 'inks', 'lines', 'accent', 'link', 'ok', 'layout'].flatMap((g) => DERIVED[g as keyof typeof DERIVED]));
const PX = /^(?:0|\d+(?:\.\d{1,2})?px)$/;
const FIXED = new Set<string>([...Object.values(FACE_STACKS), ...MODES.flatMap((m) => Object.values(SHADOWS[m])), FLAT_SHADOW]);
/** The closed grammar of a derived token's value. */
function inGrammar(name: string, v: string): boolean {
  if (COLOUR_GROUPS.has(name)) {
    const see = /^rgb\((\d{1,3}) (\d{1,3}) (\d{1,3}) \/ (\d{1,2}(?:\.\d{1,2})?)%\)$/.exec(v);
    return /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/.test(v) || v === 'transparent' || (see !== null && see.slice(1, 4).every((c) => Number(c) <= 255));
  }
  if ((DERIVED.shape as readonly string[]).includes(name)) return PX.test(v) || ['999px', '50%', 'visible', 'clip'].includes(v);
  if (name === '--bw' || name.startsWith('--fs-')) return PX.test(v);
  if (name.startsWith('--t-')) return /^\d{3} \d+(?:\.\d{1,2})?px\/(?:\d+(?:\.\d{1,2})?px|var\(--lh-box-(?:body|heading|small)\)) var\(--font-(?:head|text|mono)\)$/.test(v);
  if ((DERIVED.density as readonly string[]).includes(name)) return /^var\(--(?:sp-\d+|pad-surface)\)$/.test(v);
  if ((DERIVED.motion as readonly string[]).includes(name)) return /^(?:var\(--dur-[0-4]\)|0ms)$/.test(v);
  return FIXED.has(v);
}
/** Everything wrong with one derive() result. */
function outputProblems(out: ReadonlyMap<string, string>): string[] {
  const p: string[] = [];
  const keys = [...out.keys()].sort();
  if (JSON.stringify(keys) !== JSON.stringify(ALL_DERIVED)) p.push(`keys differ from the derived class: +${keys.filter((k) => !ALL_DERIVED.includes(k))} -${ALL_DERIVED.filter((k) => !keys.includes(k))}`);
  for (const [n, v] of out) {
    if (NOT_DERIVED.has(n)) p.push(`writes a token that is not derived: ${n}`);
    if (!inGrammar(n, v)) p.push(`value outside the grammar: ${n}: ${JSON.stringify(v)}`);
  }
  return p;
}

/** Every derived token whose value from Hoody's seeds is not Hoody's own: a colour must have the same channels and the
 *  same alpha as Hoody's resolved value (only the spelling may differ: `#fff` and `#ffffff`), anything else the same
 *  text. No tolerance. */
function parityOff(want: ReadonlyMap<string, string>, got: ReadonlyMap<string, string>): string[] {
  const off: string[] = [];
  for (const [n, v] of got) {
    const w = (want.get(n) ?? '').replace(/\s+/g, ' ').trim();
    if (COLOUR_GROUPS.has(n)) {
      const a = colourOf(want, w, n);
      const b = colourOf(new Map(), v, n);
      if (![0, 1, 2, 3].every((i) => a[i] === b[i])) off.push(`${n}: ${w} -> ${v}`);
    } else if (w !== v) off.push(`${n}: ${w} -> ${v}`);
  }
  return off;
}

describe('Hoody parity', () => {
  it.each(MODES)("Hoody's seeds give every derived token of %s back exactly", (mode) => {
    const got = derive(HOODY_SEEDS, mode);
    expect(got.size).toBe(ALL_DERIVED.length);
    expect(parityOff(tokenMap(DEFAULT, mode), got)).toEqual([]);
  });
  it.each(MODES)("Hoody's map with derive's values laid over it keeps every verdict of Hoody's own (%s)", (mode) => {
    const hoody = tokenMap(DEFAULT, mode);
    const made = new Map([...hoody, ...derive(HOODY_SEEDS, mode)]);
    expect(madeProblems(made, mode, hoody)).toEqual(madeProblems(hoody, mode, hoody));
    expect(lookProblems(made, mode, hoody)).toEqual(lookProblems(hoody, mode, hoody));
    expect(lineProblems(made, mode)).toEqual(lineProblems(hoody, mode));
  });
  it('the comparison catches one alpha step and one channel step', () => {
    const hoody = tokenMap(DEFAULT, 'light');
    const got = derive(HOODY_SEEDS, 'light');
    // Hoody's second hairline is 6%; an eight-digit hex can only say 15/255 (5.88%).
    expect(parityOff(hoody, new Map([['--hx-line-2', '#1010100f']]))).toEqual(['--hx-line-2: rgb(16 16 16 / 6%) -> #1010100f']);
    const bg = got.get('--hx-bg')!;
    const nudged = `#${(parseInt(bg.slice(1), 16) + 1).toString(16).padStart(6, '0')}`;
    expect(parityOff(hoody, new Map([['--hx-bg', nudged]]))).toHaveLength(1);
  });
  it('the comparison has no tolerance: an alpha off by a hair, and the channels of a clear colour, count', () => {
    const want = new Map([['--hx-line-2', 'rgb(16 16 16 / 6%)'], ['--hx-line', 'transparent']]);
    expect(parityOff(want, new Map([['--hx-line-2', 'rgb(16 16 16 / 6.00000000000001%)']]))).toHaveLength(1);
    expect(parityOff(want, new Map([['--hx-line', 'rgb(255 0 0 / 0%)']]))).toEqual(['--hx-line: transparent -> rgb(255 0 0 / 0%)']);
    expect(parityOff(want, new Map([['--hx-line', 'rgb(0 0 0 / 0%)'], ['--hx-line-2', 'rgb(16 16 16 / 6%)']]))).toEqual([]);
  });
});

describe('how a colour is written', () => {
  it('opaque as #rrggbb, see-through as rgb() with the alpha as a percent to two decimals, kept exactly', () => {
    expect(colourText([16, 16, 16])).toBe('#101010');
    expect(colourText([16, 16, 16], 0.06)).toBe('rgb(16 16 16 / 6%)');
    expect(colourText([16, 16, 16], 0.045)).toBe('rgb(16 16 16 / 4.5%)');
    expect(colourText([15.6, 255.4, -0.2], 0.123456)).toBe('rgb(16 255 0 / 12.35%)');
    expect(colourText([16, 16, 16], 0.99999)).toBe('#101010');
    expect(colourText([16, 16, 16], 1.5)).toBe('#101010');
    expect(colourText([16, 16, 16], -1)).toBe('rgb(16 16 16 / 0%)');
    // A whole step of 255 that is no two-decimal percent stays a step (Hoody's #0000004d scroll thumb).
    expect(colourText([0, 0, 0], 77 / 255)).toBe('#0000004d');
    expect(colourText([0, 0, 0], 51 / 255)).toBe('rgb(0 0 0 / 20%)');
    expect(colourText([0, 0, 0], 77 / 255 + 1e-6)).toBe('rgb(0 0 0 / 30.2%)');
    for (const a of [0.03, 0.045, 0.05, 0.06, 0.07, 0.11, 0.12, 0.14, 0.16, 0.22, 0.38, 0.45, 0.55, 0.7, 0.72]) {
      const [, , , alpha] = colourOf(new Map(), colourText([0, 0, 0], a), 'x');
      expect(Math.abs(alpha - a), String(a)).toBeLessThan(1e-12);
      expect(alphaPercent(a)).toBe(Number((a * 100).toFixed(2)));
    }
  });
});

describe('what derive writes', () => {
  it('exactly the derived class, in the grammar, for any valid seeds; never the shell frame', () => {
    const r = rng(20261221);
    for (let i = 0; i < 1500; i++) {
      const s = randomSeeds(r);
      for (const mode of MODES) {
        const out = derive(s, mode);
        const p = outputProblems(out);
        if (p.length) expect(p, `case ${i} ${mode}: ${JSON.stringify(s)}`).toEqual([]);
        expect(out.has('--topbar-zone-pad') || out.has('--topbar-zone-inset') || out.has('--topbar-h')).toBe(false);
      }
    }
  });
  it('the check catches a written frame token, a following token and a value outside the grammar', () => {
    const out = derive(HOODY_SEEDS, 'light');
    expect(outputProblems(new Map([...out, ['--topbar-zone-pad', '0']]))).toContain('writes a token that is not derived: --topbar-zone-pad');
    expect(outputProblems(new Map([...out, ['--hx-link', '#000000']]))).toContain('writes a token that is not derived: --hx-link');
    expect(outputProblems(new Map([...out, ['--hx-ink', 'red;}']]))).toContain('value outside the grammar: --hx-ink: "red;}"');
    expect(outputProblems(new Map([...out, ['--hx-line', '#1010101c0']]))).toContain('value outside the grammar: --hx-line: "#1010101c0"');
    expect(outputProblems(new Map([...out, ['--hx-line', 'rgb(256 16 16 / 11%)']]))).toContain('value outside the grammar: --hx-line: "rgb(256 16 16 / 11%)"');
    expect(outputProblems(new Map([...out, ['--hx-line', 'rgb(16 16 16 / 100%)']]))).toContain('value outside the grammar: --hx-line: "rgb(16 16 16 / 100%)"');
    expect(outputProblems(new Map([...out, ['--r-1', 'calc(1px)']]))).toContain('value outside the grammar: --r-1: "calc(1px)"');
    const less = new Map(out);
    less.delete('--hx-bg');
    expect(outputProblems(less)[0]).toMatch(/^keys differ from the derived class/);
  });
  it('the solid current-row mark is the ink plate with the on-ink text', () => {
    const s: ThemeSeeds = { ...HOODY_SEEDS, layout: { ...HOODY_SEEDS.layout, navPick: 'solid' } };
    for (const mode of MODES) {
      const out = derive(s, mode);
      expect(out.get('--nav-pick')).toBe(out.get('--hx-ink'));
      expect(out.get('--nav-pick-ink')).toBe(out.get('--hx-on-ink'));
    }
  });
  it('corners, line weight, scale, faces, density, motion and depth come from their tables', () => {
    const s: ThemeSeeds = {
      ...HOODY_SEEDS,
      shape: { corner: 'round', radius: 8, lineWeight: 1.5 },
      type: { scale: 1.25, head: 'geist', text: 'geist-mono' },
      density: 'roomy',
      motion: 'none',
      depth: 'flat',
    };
    const out = derive(s, 'light');
    expect([out.get('--r-0'), out.get('--r-1'), out.get('--r-2'), out.get('--r-swatch'), out.get('--card-cut'), out.get('--card-clip')]).toEqual(['10px', '8px', '12px', '4px', '0px', 'clip']);
    expect(out.get('--bw')).toBe('1.5px');
    expect(out.get('--fs-md')).toBe('16.25px');
    expect(out.get('--t-heading')).toBe('650 22.5px/var(--lh-box-heading) var(--font-head)');
    expect(out.get('--t-display')).toBe('650 42.5px/47.5px var(--font-head)');
    expect(out.get('--font-head')).toBe(FACE_STACKS.geist);
    expect(out.get('--font-text')).toBe(FACE_STACKS['geist-mono']);
    expect(out.get('--pad-card-y')).toBe('var(--sp-5)');
    expect(out.get('--dur-enter')).toBe('0ms');
    expect(out.get('--sh-surface')).toBe(FLAT_SHADOW);
    expect(derive({ ...s, shape: { corner: 'square', radius: 8, lineWeight: 1 } }, 'light').get('--r-1')).toBe('0');
  });
  it('a heavier line seed makes the hairlines stronger, a lighter one weaker', () => {
    const base = derive(HOODY_SEEDS, 'light').get('--hx-line')!;
    const darker = derive({ ...HOODY_SEEDS, colours: { ...HOODY_SEEDS.colours, light: { ...HOODY_SEEDS.colours.light, line: '#c0c0c0' } } }, 'light').get('--hx-line')!;
    const lighter = derive({ ...HOODY_SEEDS, colours: { ...HOODY_SEEDS.colours, light: { ...HOODY_SEEDS.colours.light, line: '#f2f2f2' } } }, 'light').get('--hx-line')!;
    const alpha = (v: string) => colourOf(new Map(), v, '--hx-line')[3];
    expect(alpha(darker)).toBeGreaterThan(alpha(base));
    expect(alpha(lighter)).toBeLessThan(alpha(base));
  });
  it('changing only the header ground changes no token: it is stored, and derives nothing until a later batch applies it whole', () => {
    expect(NO_EFFECT_YET).toEqual(['layout.headerGround']);
    expect(HEADER_GROUNDS.length).toBeGreaterThan(1);
    const r = rng(7);
    for (const s of [HOODY_SEEDS, ...Array.from({ length: 40 }, () => randomSeeds(r))])
      for (const mode of MODES) {
        const outs = HEADER_GROUNDS.map((headerGround) => [...derive({ ...s, layout: { ...s.layout, headerGround } }, mode)]);
        for (const o of outs.slice(1)) expect(o, `${mode} ${JSON.stringify(s)}`).toEqual(outs[0]);
      }
  });
  it('every other seed changes at least one token, so "no effect yet" names exactly the seeds that do nothing', () => {
    const round: ThemeSeeds = { ...HOODY_SEEDS, shape: { ...HOODY_SEEDS.shape, corner: 'round' } };
    const both = (s: ThemeSeeds) => JSON.stringify(MODES.map((m) => [...derive(s, m)]));
    const base = both(round);
    const other = <T,>(list: readonly T[], v: T): T => list.find((x) => x !== v)!;
    const variants: Record<string, ThemeSeeds> = {
      'shape.corner': { ...round, shape: { ...round.shape, corner: 'square' } },
      'shape.radius': { ...round, shape: { ...round.shape, radius: round.shape.radius === RADIUS.most ? RADIUS.least : RADIUS.most } },
      'shape.lineWeight': { ...round, shape: { ...round.shape, lineWeight: other(LINE_WEIGHTS, round.shape.lineWeight) } },
      'type.scale': { ...round, type: { ...round.type, scale: other(SCALES, round.type.scale) } },
      'type.head': { ...round, type: { ...round.type, head: other(FACES, round.type.head) } },
      'type.text': { ...round, type: { ...round.type, text: other(FACES, round.type.text) } },
      density: { ...round, density: other(DENSITIES, round.density) },
      motion: { ...round, motion: other(MOTIONS, round.motion) },
      depth: { ...round, depth: other(DEPTHS, round.depth) },
      'layout.navPick': { ...round, layout: { ...round.layout, navPick: other(NAV_PICKS, round.layout.navPick) } },
    };
    for (const m of MODES)
      for (const role of ROLES) {
        const c = round.colours[m][role];
        variants[`colours.${m}.${role}`] = { ...round, colours: { ...round.colours, [m]: { ...round.colours[m], [role]: c === '#7f3fbf' ? '#3fbf7f' : '#7f3fbf' } } };
      }
    const still = Object.entries(variants).filter(([, s]) => both(s) === base).map(([k]) => k);
    expect(still).toEqual([]);
    const leaves = (o: object, at = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? leaves(v, `${at}${k}.`) : [`${at}${k}`]));
    const seeds = leaves(round).filter((p) => p !== 'v');
    expect([...Object.keys(variants), ...NO_EFFECT_YET].sort()).toEqual(seeds.sort());
  });
});

describe('seeds that are not schema values', () => {
  const bad: [string, (s: ThemeSeeds) => unknown][] = [
    ['a short hex', (s) => (s.colours.light.ink = '#fff')],
    ['an upper-case hex', (s) => (s.colours.light.ink = '#FFFFFF')],
    ['a colour name', (s) => (s.colours.dark.card = 'red')],
    ['a hex with CSS after it', (s) => (s.colours.light.accent = '#ffffff;}')],
    ['a hex with a new line', (s) => (s.colours.light.accent = '#ffffff\n')],
    ['a url', (s) => (s.colours.light.ground = 'url(x)')],
    ['a missing role', (s) => delete (s.colours.dark as Partial<Colours>).ok],
    ['a corner with CSS', (s) => ((s.shape as { corner: string }).corner = 'cut;}')],
    ['a radius between steps', (s) => (s.shape.radius = 2.5)],
    ['a radius as text', (s) => ((s.shape as { radius: unknown }).radius = '6')],
    ['a scale off the list', (s) => ((s.type as { scale: number }).scale = 1.07)],
    ['a face off the list', (s) => ((s.type as { head: string }).head = 'Comic Sans')],
    ['a navPick of __proto__', (s) => ((s.layout as { navPick: string }).navPick = '__proto__')],
    ['a depth off the list', (s) => ((s as { depth: string }).depth = 'deep')],
  ];
  it.each(bad)('%s throws before anything is made', (_, edit) => {
    const s = structuredClone(HOODY_SEEDS);
    edit(s);
    expect(() => derive(s, 'light')).toThrow(/^derive: /);
  });
});

describe('the shipped looks as seeds', () => {
  it('each shipped look reads back as a valid seed document', () => {
    // The first seven, and the looks that came after them.
    expect(LOOK_NAMES).toEqual(expect.arrayContaining(['hoody', 'aurora', 'console', 'fresh', 'paper', 'studio', 'swiss', 'objects', 'precise', 'ink']));
    for (const look of LOOK_NAMES) {
      const s = seedsOf(tokenMap(look, 'light'), tokenMap(look, 'dark'));
      const text = writeSeeds(s);
      expect(text, look).not.toBeNull();
      expect(readSeeds(text).ok, look).toBe(true);
      for (const mode of MODES) expect(outputProblems(derive(s, mode)), `${look} ${mode}`).toEqual([]);
    }
  });
  it('Hoody reads back as its pinned seeds: cut corners, line 1, scale 1, Oxanium over Geist, regular, full, soft, plate, card', () => {
    expect(HOODY_SEEDS.shape).toEqual({ corner: 'cut', radius: 6, lineWeight: 1 });
    expect(HOODY_SEEDS.type).toEqual({ scale: 1, head: 'oxanium', text: 'geist' });
    expect([HOODY_SEEDS.density, HOODY_SEEDS.motion, HOODY_SEEDS.depth]).toEqual(['regular', 'full', 'soft']);
    expect(HOODY_SEEDS.layout).toEqual({ navPick: 'plate', headerGround: 'card' });
    expect(HOODY_SEEDS.colours.light.line).toBe('#e5e5e5');
  });
});

describe('a proposal made whole', () => {
  const proposal = (dark?: Colours, layout: ProposalSeeds['layout'] = {}): ProposalSeeds => ({
    v: 1,
    colours: { light: { ...HOODY_SEEDS.colours.light, accent: '#ff3366', link: '#0060df', ground: '#f4f0ff' }, ...(dark ? { dark } : {}) },
    shape: HOODY_SEEDS.shape,
    type: HOODY_SEEDS.type,
    density: 'regular',
    motion: 'full',
    depth: 'soft',
    layout,
  });
  it("a missing dark half takes Hoody dark's lightness, the light hue and at most Hoody dark's chroma", () => {
    const whole = completeProposal(proposal());
    for (const r of ROLES) {
      const [l, c, h] = oklch(rgbOf(whole.colours.dark[r]));
      const [hl, hc] = oklch(rgbOf(HOODY_SEEDS.colours.dark[r]));
      const [, lc, lh] = oklch(rgbOf(whole.colours.light[r]));
      expect(Math.abs(l - hl), r).toBeLessThan(0.02);
      expect(c, r).toBeLessThanOrEqual(Math.min(lc, hc) + 0.01);
      if (c > 0.03) expect(Math.min(Math.abs(h - lh), 360 - Math.abs(h - lh)), r).toBeLessThan(4);
    }
    expect(readSeeds(writeSeeds(whole)).ok).toBe(true);
  });
  it("a given dark half and given layout keys are kept; missing layout keys are Hoody's", () => {
    const dark = { ...HOODY_SEEDS.colours.dark, accent: '#00ffaa' };
    expect(completeProposal(proposal(dark, { navPick: 'solid' }))).toMatchObject({ colours: { dark }, layout: { navPick: 'solid', headerGround: 'card' } });
    expect(completeProposal(proposal(undefined, { headerGround: 'ground' })).layout).toEqual({ navPick: 'plate', headerGround: 'ground' });
  });
});
