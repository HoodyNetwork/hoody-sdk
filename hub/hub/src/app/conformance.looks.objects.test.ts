// What the look Objects never shows (shell/looks.ts, a skin over Studio). Studio has paper grounds and stepped corners, so
// a page that writes one of them itself keeps it under Objects:
//   - a stepped corner (a clip-path polygon with small stairs, or a box moved 2 to 4 px to three sides or more by hard
//     shadows) needs a way for a skin, `var(--pro-card, var(--own-steps))`,
//     or a rule for `:root[data-hx-skin]` in the same file that sets the same property on the same class;
//   - a paper (warm, light) ground by day or an olive one at night, in the tokens in force and in a page's own backgrounds;
//   - violet to pink, in the tokens in force and in any hex colour of the source.
// Read from the source: hex colours and token values. A colour made in the browser some other way is not seen here.
// The exceptions are listed by name with their reason; one that is no longer needed fails too.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import { colourOf, type RGBA } from '../kit/theme/colour';
import { stripComments, tokenMap, topRules, type Mode } from './conformance/lookTokens';

const SRC = join(import.meta.dirname, '..');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8');
const files = (readdirSync(SRC, { recursive: true }) as string[])
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => /\.(css|tsx?)$/.test(f) && !/\.test\.|\.d\.ts$/.test(f) && !f.startsWith('kit/themes/') && f !== 'kit/tokens.css' && f !== 'kit/night.css')
  .sort();

// ── Judges ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** Hue in degrees, saturation, lightness and the distance between the strongest and the weakest channel (0 to 1). */
function hsl([r, g, b]: readonly number[]) {
  const [R, G, B] = [r! / 255, g! / 255, b! / 255];
  const max = Math.max(R, G, B), min = Math.min(R, G, B), d = max - min, l = (max + min) / 2;
  const h = d === 0 ? 0 : max === R ? ((G - B) / d + 6) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return { h: h * 60, s: d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)), l, d };
}
const isViolet = (c: readonly number[]) => { const { h, s, d } = hsl(c); return h >= 252 && h <= 340 && s > 0.25 && d > 0.08; };
const isPaper = (c: readonly number[]) => { const { h, s, l, d } = hsl(c); return l > 0.86 && l < 0.995 && d > 0.008 && h > 25 && h < 110 && s < 0.6; };
const isOlive = (c: readonly number[]) => { const { h, s, l, d } = hsl(c); return l < 0.35 && d > 0.012 && h > 30 && h < 170 && s > 0.04 && s < 0.3; };
const hexes = (text: string) => [...text.matchAll(/#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b/gi)].map((m) => {
  const v = m[0].slice(1), long = v.length < 6 ? [...v].map((x) => x + x).join('') : v;
  return { hex: m[0], rgb: [0, 2, 4].map((i) => parseInt(long.slice(i, i + 2), 16)) };
});
/** At least three small steps in a polygon of ten points or more: a corner of stairs, not an arrow or a slant. */
const hasStairs = (value: string) =>
  [...value.matchAll(/polygon\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g)].some(([p]) => (p.match(/\b[2-4]px\b|var\(--(?:a|step)\)/g) ?? []).length >= 3 && p.split(',').length >= 10);

/** The lengths a `--notch-*` token of kit/tokens.css stands for. */
const NOTCH: Readonly<Record<string, string>> = { start: '-4px 0 0', end: '4px 0 0', top: '0 -4px 0', foot: '0 4px 0', 'top-start': '-4px -4px 0', 'top-end': '4px -4px 0' };

/** The same corner drawn with shadows: hard ones to three sides or more. A fallback behind a skin's shape does not count. */
function hasStairShadow(value: string): boolean {
  if (/^var\(--(?:pro|shape)-/.test(value)) return false;
  const sides = [...value.replace(/var\(--notch-([\w-]+)\)/g, (whole, side: string) => NOTCH[side] ?? whole).replace(/\s+/g, ' ').matchAll(/(?:^|, ?)(?:(-?)[2-4]px 0|0 (-?)[2-4]px) 0 /g)].map((m) => (m[1] === undefined ? `y${m[2]}` : `x${m[1]}`));
  return new Set(sides).size >= 3;
}

/** The tokens in force: a skin's own values, then those every skin shares (`:root[data-hx-skin]`). */
function inForce(mode: Mode): Map<string, string> {
  const map = tokenMap('objects', mode);
  for (const f of ['kit/skins.css', 'kit/pro/pro.css']) {
    for (const { selector, decls } of topRules(stripComments(read(f)))) {
      if (selector.split(',').some((one) => one.trim() === ':root[data-hx-skin]' || one.trim() === `:root[data-hx-skin][data-hx-theme="${mode}"]`)) for (const [k, v] of decls) if (k.startsWith('--')) map.set(k, v);
    }
  }
  return map;
}
function colourIn(map: ReadonlyMap<string, string>, name: string): RGBA | null {
  try { return colourOf(map, map.get(name)!, name); } catch { return null; }
}

/** The finds without the named exceptions, and the exceptions without a find. */
function against(found: readonly { at: string; what: string }[], allowed: Readonly<Record<string, string>>) {
  const at = new Set(found.map((f) => f.at));
  return { found: found.filter((f) => !Object.hasOwn(allowed, f.at)).map((f) => `${f.at}: ${f.what}`), notNeeded: Object.keys(allowed).filter((k) => !at.has(k)) };
}
/** Nothing found that is not listed, nothing listed that is not found; the message names each. */
function clean(found: readonly { at: string; what: string }[], allowed: Readonly<Record<string, string>>) {
  const r = against(found, allowed);
  expect(r, [...r.found, ...r.notNeeded.map((k) => `${k}: listed, not found`)].join(' | ')).toEqual({ found: [], notNeeded: [] });
}

// ── Stepped corners ──────────────────────────────────────────────────────────────────────────────────────────────
const STAIRS_OK: Readonly<Record<string, string>> = {};

/** A stylesheet's stepped corners no skin can make smooth: [class, property]. */
function stairsLeft(css: string): [string, string][] {
  const root = postcss.parse(stripComments(css)), left: [string, string][] = [], skin: { selector: string; prop: string }[] = [];
  root.walkRules((r) => { if (r.selector.includes('data-hx-skin')) r.walkDecls((d) => { skin.push({ selector: r.selector, prop: d.prop }); }); });
  root.walkDecls((d) => {
    if (d.parent?.type !== 'rule' || !(hasStairs(d.value) || (d.prop === 'box-shadow' && hasStairShadow(d.value)))) return;
    const { selector } = d.parent as postcss.Rule;
    if (selector.includes('data-hx-skin')) return;
    // `--own-steps` is read only behind a skin's shape.
    if (d.prop.startsWith('--own-')) {
      const uses = css.split(`var(${d.prop})`).length - 1, behind = [...css.matchAll(new RegExp(`var\\(--(?:pro|shape)-[\\w-]+,\\s*var\\(${d.prop}\\)\\)`, 'g'))].length;
      if (uses > 0 && uses === behind) return;
    }
    // Split between selectors only: a comma inside :is(...) or :has(...) starts no new one.
    const classes = postcss.list.comma(selector).map((part) => part.match(/\.[\w-]+/g)?.at(-1) ?? part.trim());
    for (const c of new Set(classes)) if (!skin.some((x) => x.prop === d.prop && x.selector.match(/\.[\w-]+/g)?.includes(c))) left.push([c, d.prop]);
  });
  return left;
}

describe('Objects: no stepped corner', () => {
  it('every stepped corner of a stylesheet has a way for a skin', () => {
    const found = files.filter((f) => f.endsWith('.css')).flatMap((f) => stairsLeft(read(f)).map(([c, prop]) => ({ at: `${f} ${c}`, what: prop })));
    clean(found, STAIRS_OK);
  });
  it('no shape token in force has steps', () => {
    for (const mode of ['light', 'dark'] as const) expect([...inForce(mode)].filter(([, v]) => hasStairs(v)).map(([k]) => k), mode).toEqual([]);
  });
  it('sees one that is left, and one that has its way', () => {
    const steps = 'polygon(8px 0, calc(100% - 8px) 0, calc(100% - 8px) 4px, calc(100% - 4px) 4px, calc(100% - 4px) 8px, 100% 8px, 100% 100%, 0 100%, 0 8px, 4px 8px, 4px 4px, 8px 4px)';
    expect(stairsLeft(`.card { clip-path: ${steps}; }`)).toEqual([['.card', 'clip-path']]);
    expect(stairsLeft(`.card { clip-path: ${steps}; } :global(:root[data-hx-skin]) .card { clip-path: var(--shape-card); }`)).toEqual([]);
    const shadows = '-4px 0 0 var(--line), 4px 0 0 var(--line), 0 -4px 0 var(--line), 0 4px 0 var(--line), 0 16px 40px rgb(0 0 0 / 18%)';
    expect(stairsLeft(`.card { box-shadow: ${shadows}; }`)).toEqual([['.card', 'box-shadow']]);
    expect(stairsLeft(`.card { box-shadow: ${shadows}; } :global(:root[data-hx-skin]) .card { box-shadow: 0 0 0 4px var(--line); }`)).toEqual([]);
    expect(stairsLeft(`.card { box-shadow: var(--pro-bubble, ${shadows}); }`)).toEqual([]);
    expect(stairsLeft(`:is([data-a]:has([data-b], [data-c]), [data-d]) .card { box-shadow: ${shadows}; }`)).toEqual([['.card', 'box-shadow']]);
    expect(stairsLeft(`.card { --own-steps: ${steps}; --steps: var(--pro-card, var(--own-steps)); }`)).toEqual([]);
    expect(stairsLeft(`.card { --own-steps: ${steps}; clip-path: var(--own-steps); }`)).toEqual([['.card', '--own-steps']]);
  });
});

// ── Grounds ──────────────────────────────────────────────────────────────────────────────────────────────────────
const STATE = 'a state colour (fine, caution) on a dark ground';
const GRAY = 'nearly neutral gray: a small part, never the ground of a page';
const TOKEN_GROUND_OK: Readonly<Record<string, string>> = {
  '--hx-acc-soft-lt': GRAY,
  '--hx-acc-soft': GRAY,
  '--hx-app-ink': 'an ink',
  '--strip-tile-ink': 'an ink',
  '--ask-bg': 'a state colour: what waits for your decision',
  '--hx-ok-t': STATE,
  '--hx-warn-t': STATE,
  '--hx-stripe-gap': STATE,
  '--hx-notice-ok-line': STATE,
  '--hx-tag-ok-bg': STATE,
  '--hx-tag-ok-edge': STATE,
  '--hx-tag-warn-bg': STATE,
  '--night-ok-ground': STATE,
  '--night-ok-line': STATE,
  '--night-warn-ground': STATE,
};
const DRAWN = 'part of a drawn screen or device, the same in every look';
const PAGE_GROUND_OK: Readonly<Record<string, string>> = {
  'pages/ai/beside/Sample.module.css .page': DRAWN,
  'pages/ai/beside/Sample.module.css .term': DRAWN,
  'pages/ai/beside/Sample.module.css .desktop': DRAWN,
  'pages/billing/lineup/lineup.module.css .lcd': DRAWN,
  'kit/machine/machine.module.css .lcd': DRAWN,
};

describe('Objects: no paper ground by day, no olive one at night', () => {
  it('the tokens in force', () => {
    const found = (['light', 'dark'] as const).flatMap((mode) => {
      const map = inForce(mode);
      return [...map.keys()].flatMap((k) => { const c = colourIn(map, k); return c && c[3] > 0.3 && (mode === 'light' ? isPaper(c) : isOlive(c)) ? [{ at: k, what: `${mode} ${map.get(k)}` }] : []; });
    });
    clean(found, TOKEN_GROUND_OK);
  });
  it("a page's own backgrounds", () => {
    const found: { at: string; what: string }[] = [];
    for (const f of files.filter((x) => x.endsWith('.css'))) {
      const css = stripComments(read(f)), root = postcss.parse(css), skin: string[] = [];
      root.walkRules((r) => { if (r.selector.includes('data-hx-skin')) r.walkDecls(/^background/, () => { skin.push(...(r.selector.match(/\.[\w-]+/g) ?? [])); }); });
      root.walkDecls(/^background(-color|-image)?$/, (d) => {
        const { selector } = d.parent as postcss.Rule, c = selector.match(/\.[\w-]+/g)?.at(-1) ?? selector;
        const bad = hexes(d.value).filter(({ rgb }) => isPaper(rgb) || isOlive(rgb));
        if (bad.length && !skin.includes(c)) found.push({ at: `${f} ${c}`, what: bad.map((b) => b.hex).join(' ') });
      });
    }
    clean(found, PAGE_GROUND_OK);
  });
});

// ── Violet ───────────────────────────────────────────────────────────────────────────────────────────────────────
const PICKED = 'a colour a person picks for a realm or a computer';
const TOKEN_VIOLET_OK: Readonly<Record<string, string>> = { '--hx-r-purple': PICKED, '--hx-r-pink': PICKED };
const FILE_VIOLET_OK: Readonly<Record<string, string>> = {
  'kit/forms/ColorPicker.pure.ts': PICKED,
  'pages/computers/fixtures.ts': PICKED,
  'term/prim/realmColour.ts': PICKED,
  'kit/look/lookPieces.ts': 'the samples of other looks',
  'kit/theme/tune.ts': PICKED,
  'pages/board/options/themes.ts': 'the terminal themes a person picks, by their own colours',
  'term/prim/tokens.ts': 'the sixteen colours of a terminal',
  'pages/bots/parts/apps/marks.ts': 'the marks of other programs',
  'kit/steps/StartPage.module.css': 'the sample looks of a small page a person picks from, one of them violet',
  'pages/noserver/sampleScreens.ts': 'the number of an issue in a drawn terminal (#214), no colour',
};

describe('Objects: no violet or pink', () => {
  it('the tokens in force', () => {
    const found = (['light', 'dark'] as const).flatMap((mode) => {
      const map = inForce(mode);
      return [...map.keys()].flatMap((k) => { const c = colourIn(map, k); return c && c[3] > 0.1 && isViolet(c) ? [{ at: k, what: `${mode} ${map.get(k)}` }] : []; });
    });
    clean(found, TOKEN_VIOLET_OK);
  });
  it('signs, drawings, pages and samples', () => {
    const found = files.flatMap((f) => { const bad = hexes(read(f)).filter(({ rgb }) => isViolet(rgb)); return bad.length ? [{ at: f, what: [...new Set(bad.map((b) => b.hex))].join(' ') }] : []; });
    clean(found, FILE_VIOLET_OK);
  });
});
