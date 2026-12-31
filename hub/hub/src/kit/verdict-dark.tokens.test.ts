// The dark values for the Verdict plate and the Track, read from tokens.css. The Verdict `state` plate's
// text tints reach 4.5:1 on the plate in light and dark, the good tint under every highlight colour; the dark plate's
// edge, drawn over the plate, reaches 4:1 (a margin over 3:1) beside every dark surface a drawer or dialog uses; a Track node's number reaches 4.5:1 on its node
// (the done node's tick, a graphic, 3:1); and the Track draws no accent, so a now node
// against --hx-acc-soft in dark does not arise.
// The readability rules run for every look (shell/looks.ts, read by app/conformance/lookTokens.ts); the plates' design
// values (the light edge, the white feature plate, the dark feature plate's verdict values) are the default look's.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT, HIGHLIGHTS, LOOK_NAMES, lookLabel, THEME_FILES, tokenMap } from '../app/conformance/lookTokens';
import { colour, lum, over, ratio, resolve } from './theme/colour';
import { excused, FEATURE_EDGES, FEATURE_TEXT, PLATE_GROUNDS, SHORTFALLS, surfaceProblems, TRACK_PAIRS, VERDICT_TEXT } from './theme/rules';

const css = readFileSync(join(import.meta.dirname, 'tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function block(selector: string): Map<string, string> {
  const at = css.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`no block ${selector}`);
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
  const out = new Map<string, string>();
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out.set(m[1]!, m[2]!.trim());
  return out;
}

const light = block(':root');
const dark = new Map([...light, ...block(':root[data-hx-theme="dark"]')]);

/** A token over a ground, both resolved in the theme (a translucent token composited over it). A ground that is not
 *  opaque is laid over each ground it can sit on first, and the worst of those is the score: its own channels without
 *  their alpha are not what a person sees. */
const on = (theme: Map<string, string>, fg: string, bg: string) => {
  const plate = colour(theme, bg);
  const grounds = plate[3] >= 1 ? [plate] : PLATE_GROUNDS.map((g) => over(plate, colour(theme, g)));
  return Math.min(...grounds.map((ground) => ratio(over(colour(theme, fg), ground), ground)));
};

/** [name, tokens, look, theme] for every look in light and dark; the default's names are plain 'light' and 'dark'. */
const themes = LOOK_NAMES.flatMap((look) => (['light', 'dark'] as const).map((mode) => [lookLabel(look, mode), tokenMap(look, mode), look, mode] as const));

describe('the shared judge (kit/theme/rules.ts) reads these plates', () => {
  it('the lists it reads are the plates the kit draws', () => {
    expect(PLATE_GROUNDS).toEqual(['--hx-bg', '--hx-card', '--hx-raised', '--hx-fill']);
    expect(VERDICT_TEXT).toEqual(['--hx-verdict-ink', '--hx-verdict-muted', '--hx-verdict-next', '--hx-verdict-warn', '--hx-verdict-danger', '--hx-verdict-good']);
    expect(FEATURE_TEXT).toEqual(['--hx-feature-ink', '--hx-feature-muted', '--hx-feature-next', '--hx-feature-accent', '--hx-feature-warn', '--hx-feature-danger', '--hx-feature-good']);
    expect(FEATURE_EDGES).toEqual(['--hx-feature-edge', '--hx-feature-frame', '--hx-feature-tile-edge']);
  });
  it.each(themes)('%s: it finds every plate, Track and popover pair at its floor, under every highlight, but for the pairs its look names', (_, _theme, look, mode) => {
    for (const hl of ['', ...HIGHLIGHTS]) {
      const t = tokenMap(look, mode, hl);
      // A named pair is excused only down to its shipped reach, as the look tests excuse it.
      expect(surfaceProblems(t, mode).filter((p) => !excused(`${look}/${mode}`, t, p)), hl).toEqual([]);
    }
  });
  it('it names a see-through dark plate, a tint the colour of its plate, a feature edge the colour of its plate', () => {
    const swiss = (mode: 'light' | 'dark', decls: string) => tokenMap('swiss', mode, '', `${THEME_FILES.get('swiss')!}\n:root[data-hx-look="swiss"]${mode === 'dark' ? '[data-hx-theme="dark"]' : ''} { ${decls} }`);
    expect(surfaceProblems(swiss('dark', '--hx-verdict-bg: transparent;'), 'dark').join('\n')).toContain('verdict: --hx-verdict-bg deeper than --hx-bg');
    expect(surfaceProblems(swiss('light', '--hx-verdict-good: var(--hx-verdict-bg);'), 'light').join('\n')).toContain('verdict: --hx-verdict-good on --hx-verdict-bg: 1.00:1');
    expect(surfaceProblems(swiss('light', '--hx-feature-edge: var(--hx-feature-bg);'), 'light').join('\n')).toContain('feature: --hx-feature-edge on --hx-feature-bg: 1.00:1');
  });
});

describe('the Verdict state plate', () => {
  it.each(themes)('%s: every --hx-verdict-* text tint reaches 4.5:1 on the plate', (_, theme) => {
    for (const t of VERDICT_TEXT) expect(on(theme, t, '--hx-verdict-bg'), t).toBeGreaterThanOrEqual(4.5);
  });

  it.each(themes)('%s: the good tint (the accent) reaches 4.5:1 on the plate under every highlight colour', (_, _theme, look, mode) => {
    for (const hl of HIGHLIGHTS) {
      const t = tokenMap(look, mode, hl);
      expect(on(t, '--hx-verdict-good', '--hx-verdict-bg'), hl).toBeGreaterThanOrEqual(4.5);
    }
  });

  /** The dark plate as painted on a ground (laid over it where it is see-through), and its edge drawn over that. */
  const deepest = (dk: Map<string, string>, g: string) => {
    const ground = colour(dk, g);
    const plate = over(colour(dk, '--hx-verdict-bg'), ground);
    // The CutFrame stroke sits on the plate's own pixels: composite it there, then compare with the ground outside.
    return { deeper: lum(plate) < lum(ground), edge: ratio(over(colour(dk, '--hx-verdict-edge'), plate), ground) };
  };
  it.each(LOOK_NAMES.map((look) => [lookLabel(look, 'dark'), tokenMap(look, 'dark')] as const))('%s: the plate is the deepest surface; its edge, drawn over the plate, reaches 4:1 beside every surface a drawer, dialog or popover uses', (_, dk) => {
    for (const g of PLATE_GROUNDS) {
      expect(deepest(dk, g).deeper, g).toBe(true);
      expect(deepest(dk, g).edge, g).toBeGreaterThanOrEqual(4);
    }
  });

  it.each(['transparent', 'rgb(0 0 0 / 0%)', '#0000'])('a see-through dark plate (%s) is not the deepest surface', (v) => {
    const dk = tokenMap('swiss', 'dark', '', `${THEME_FILES.get('swiss')!}\n:root[data-hx-look="swiss"][data-hx-theme="dark"] { --hx-verdict-bg: ${v}; }`);
    expect(PLATE_GROUNDS.some((g) => !deepest(dk, g).deeper)).toBe(true);
  });

  it('light: the edge is the plate itself (the ink plate needs no drawn line on a light drawer)', () => {
    expect(colour(light, '--hx-verdict-edge')).toEqual(colour(light, '--hx-verdict-bg'));
  });
});

describe('the feature plate (--hx-feature-*)', () => {
  it.each(themes)('%s: every text tint reaches 4.5:1 on the plate', (_, theme) => {
    for (const t of FEATURE_TEXT) expect(on(theme, t, '--hx-feature-bg'), t).toBeGreaterThanOrEqual(4.5);
  });

  it.each(LOOK_NAMES.map((look) => [lookLabel(look, 'light'), tokenMap(look, 'light'), look] as const))('%s: a white plate whose edge reaches 3:1 on the plate and on every ground it sits on', (_, lt, look) => {
    // White is the default look's plate; another look keeps only the edges' 3:1.
    if (look === DEFAULT) expect(colour(lt, '--hx-feature-bg')).toEqual([255, 255, 255, 1]);
    const named = SHORTFALLS[`${look}/light`] ?? []; // a look that draws the plate as an ordinary card on a hairline says so
    for (const e of FEATURE_EDGES) {
      for (const g of ['--hx-feature-bg', ...PLATE_GROUNDS]) if (!named.includes(`feature: ${e} on ${g}`)) expect(on(lt, e, g), `${e} on ${g}`).toBeGreaterThanOrEqual(3);
    }
    expect(on(lt, '--hx-feature-control-line', '--hx-feature-bg')).toBeGreaterThanOrEqual(3);
  });

  it('dark: the ink plate it always was (the --hx-verdict-* values), the frame its own colour', () => {
    for (const s of ['bg', 'ink', 'muted', 'next', 'edge', 'seg', 'warn', 'danger', 'good', 'hatch']) {
      expect(colour(dark, `--hx-feature-${s}`), s).toEqual(colour(dark, `--hx-verdict-${s}`));
    }
    expect(colour(dark, '--hx-feature-frame')).toEqual(colour(dark, '--hx-verdict-bg'));
    expect(colour(dark, '--hx-feature-tile-edge')).toEqual(colour(dark, '--hx-panel-line'));
    expect(resolve(dark, 'var(--sh-feature-top)')).toBe('0 0 #0000');
  });
});

describe('Track nodes', () => {
  const track = readFileSync(join(import.meta.dirname, 'data/Track.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (sel: string) => {
    const at = track.indexOf(`${sel} {`);
    if (at < 0) throw new Error(`no rule ${sel}`);
    const body = track.slice(track.indexOf('{', at) + 1, track.indexOf('}', at));
    const get = (p: string) => /var\((--[\w-]+)\)/.exec(new RegExp(`(?:^|;|\\s)${p}\\s*:\\s*([^;]+);`).exec(body)?.[1] ?? '')?.[1];
    return { fg: get('color'), bg: get('background') };
  };

  it('the shared judge\'s Track pairs are the colours each rule paints (a rule that sets none keeps the resting node\'s)', () => {
    const base = rule('.node');
    expect(Object.keys(TRACK_PAIRS)).toEqual(['.node', '.state_now .node', '.tone_warn .node', '.tone_danger .node', '.state_done .node']);
    for (const [sel, p] of Object.entries(TRACK_PAIRS)) {
      const r = rule(sel);
      expect({ fg: r.fg ?? base.fg, bg: r.bg ?? base.bg }, sel).toEqual({ fg: p.fg, bg: p.bg });
      expect(p.floor, sel).toBe(sel === '.state_done .node' ? 3 : 4.5);
    }
  });

  it.each(themes)('%s: a node\'s number reaches 4.5:1 on its node; the done tick 3:1', (_, theme) => {
    for (const [sel, p] of Object.entries(TRACK_PAIRS)) expect(on(theme, p.fg, p.bg), sel).toBeGreaterThanOrEqual(p.floor);
  });

  it('the Track draws the accent on a done step only: no now-node halo to weigh against --hx-acc-soft in dark', () => {
    expect(track).not.toMatch(/--hx-acc-soft/);
    const accented = [...track.matchAll(/([^{}]+)\{[^{}]*--hx-acc[^{}]*\}/g)].map((m) => m[1]!.trim());
    expect(accented).toEqual(['.state_done .node', '.across .state_done .node']);
  });
});

describe('a plate that is not opaque is judged as it shows', () => {
  // The white Verdict words on a see-through plate stand on the white page: read without the alpha they would score
  // 21:1 on black.
  for (const v of ['transparent', 'rgb(0 0 0 / 0%)', '#0000', 'rgb(0 0 0 / 4%)'])
    it(`Swiss light with --hx-verdict-bg: ${v}`, () => {
      // The mutation is laid over Swiss's own sheet: what is measured is Swiss with a see-through plate.
      const t = tokenMap('swiss', 'light', '', `${THEME_FILES.get('swiss')!}\n:root[data-hx-look="swiss"] { --hx-verdict-bg: ${v}; }`);
      expect(on(t, '--hx-verdict-ink', '--hx-verdict-bg')).toBeLessThan(1.5);
    });
  it('an opaque plate is read as it is', () => {
    const t = tokenMap('swiss', 'light');
    expect(on(t, '--hx-verdict-ink', '--hx-verdict-bg')).toBe(ratio(colour(t, '--hx-verdict-ink'), colour(t, '--hx-verdict-bg')));
  });
});
