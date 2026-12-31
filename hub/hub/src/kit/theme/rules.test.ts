// @vitest-environment node
// The look rules (kit/theme/rules.ts) over Hoody and every kit/themes/<name>.css, in both modes, under every highlight
// and with the charcoal sidebar. A shipped look may fall short only on a pair SHORTFALLS names, and every named pair must
// still fall short somewhere (a fixed one leaves the list). The floors are the exact shipped minimum; each judge is held
// to a look that breaks it; the lists the look tests read are pinned here.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONDITIONS, DEFAULT, HIGHLIGHTS, LOOK_NAMES, lookLabel, TOKEN_CONDITIONS, TOKENS_CSS, tokenMap, tokenMapUnder, type Mode } from '../../app/conformance/lookTokens';
import { colour, deltaE, hueGap, oklch, over, ratio, resolve } from './colour';
import * as R from './rules';

const MODES: readonly Mode[] = ['light', 'dark'];
/** Size tokens Hoody writes in a unit the judge cannot turn into px (a container unit). */
const UNMEASURED = ['--viewer-h-lg'];
const map = (look: string, mode: Mode, hl = '') => tokenMap(look, mode, hl);
/** The charcoal sidebar's values (tokens.css: set on the sidebar under data-hx-sidebar="charcoal", light only). */
const CHARCOAL = (() => {
  const at = TOKENS_CSS.indexOf('[data-hx-sidebar="charcoal"]');
  const body = TOKENS_CSS.slice(TOKENS_CSS.indexOf('{', at) + 1, TOKENS_CSS.indexOf('}', at));
  return [...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => `${m[1]}: ${m[2]!.trim()}`);
})();
/** A muted grey that is too faint for Studio (kit/themes/studio.css reads each stack in full), laid over its map: the
 *  stacked judge's own red case. */
const STUDIO_LIGHT_BEFORE = ['--hx-muted-text: #696b68', '--hx-faint: var(--hx-muted-text)'];
const STUDIO_DARK_BEFORE = ['--hx-muted-text: #9d9d96'];
interface State { look: string; mode: Mode; hl: string; charcoal: boolean }
const STATES: State[] = LOOK_NAMES.flatMap((look) =>
  MODES.flatMap((mode) => ['', ...HIGHLIGHTS].flatMap((hl) => (mode === 'light' ? [false, true] : [false]).map((charcoal) => ({ look, mode, hl, charcoal })))),
);
const keyOf = (s: State) => `${s.look}/${s.mode}${s.charcoal ? '/charcoal' : ''}`;
const named = (s: State) => [...(R.SHORTFALLS[`${s.look}/${s.mode}`] ?? []), ...(s.charcoal ? (R.SHORTFALLS[keyOf(s)] ?? []) : [])];
const problems = (s: State) => {
  const t = map(s.look, s.mode, s.hl);
  return R.lookProblems(t, s.mode, map(DEFAULT, s.mode, s.hl), s.charcoal ? R.withDecls(t, CHARCOAL) : undefined);
};
const nav = (s: State): R.NavMaps => {
  const t = map(s.look, s.mode, s.hl);
  return { page: t, side: s.charcoal ? R.withDecls(t, CHARCOAL) : undefined };
};

describe('every shipped look keeps every rule, or names the pair it falls short on', () => {
  for (const s of STATES)
    it(`${lookLabel(s.look, s.mode)}${s.hl ? `, highlight ${s.hl}` : ''}${s.charcoal ? ', charcoal sidebar' : ''}`, () => {
      const t = map(s.look, s.mode, s.hl);
      expect(problems(s).filter((p) => !R.excused(`${s.look}/${s.mode}`, t, p, s.charcoal))).toEqual([]);
    });
  it('the charcoal sidebar has values to judge', () => expect(CHARCOAL.length).toBeGreaterThan(8));
  it('only shipped looks are named: a made theme is held to every floor', () => {
    for (const key of Object.keys(R.SHORTFALLS)) expect(LOOK_NAMES, key).toContain(key.split('/')[0]);
    expect(Object.keys(R.SHORTFALLS).some((k) => k.startsWith('custom/'))).toBe(false);
  });
  it('every named pair still falls short under some highlight (a fixed one leaves SHORTFALLS)', () => {
    const seen = new Map<string, Set<string>>();
    for (const s of STATES) {
      const key = keyOf(s);
      const set = seen.get(key) ?? new Set<string>();
      for (const p of problems(s)) set.add(R.pairOf(p));
      seen.set(key, set);
    }
    for (const [key, pairs] of Object.entries(R.SHORTFALLS)) for (const pair of pairs) expect(seen.get(key)?.has(pair), `${key}: ${pair}`).toBe(true);
  });
  it('a name never excuses a surface pair the first judge read: only pairs the wider press reading adds are named', () => {
    // The press pairs the first judge read (its inks under its washes on its grounds), and one pair of each other
    // surface family: excused() lets none of them through for any look, mode, highlight or charcoal entry, so the
    // plate test (kit/verdict-dark.tokens.test.ts) filters out only pairs the first judge never reported.
    const firstPress = ['--hx-btn-text', '--hx-btn-icon', '--hx-ink'].flatMap((i) => ['--hx-press', '--hx-hover'].flatMap((w) => R.PRESS_GROUNDS.map((g) => `press: ${i} on ${w} over ${g}`)));
    const others = ['verdict: --hx-verdict-good on --hx-verdict-bg', 'feature: --hx-feature-ink on --hx-feature-bg', 'popover: --hx-ink on --pop-bg', 'danger-solid: --hx-danger-on on --hx-danger-solid', 'notice-icon: --hx-ok on --hx-notice-ok over --hx-bg'];
    // One family may be named in part: the feature plate's three edge lines (R.FEATURE_EDGES), for a look that draws the
    // plate as an ordinary card on a hairline. A card's edge carries no meaning alone; the plate's words stay judged.
    const plateEdge = (pair: string) => R.FEATURE_EDGES.some((e) => pair.startsWith(`feature: ${e} on `));
    for (const [key, pairs] of Object.entries(R.SHORTFALLS))
      for (const pair of pairs) {
        expect(firstPress, `${key}: ${pair}`).not.toContain(pair);
        if (!plateEdge(pair)) expect(pair, key).not.toMatch(/^(?:verdict|feature|track|popover|danger-solid|notice-icon): /);
      }
    for (const s of STATES) {
      const t = map(s.look, s.mode, s.hl);
      for (const pair of [...firstPress, ...others]) expect(R.excused(`${s.look}/${s.mode}`, t, `${pair}: 1.00:1`, s.charcoal), `${keyOf(s)} ${s.hl} ${pair}`).toBe(false);
    }
  });
  it('the measured shortfalls stay as reported: Swiss dark ring on its current row, Studio light bar line', () => {
    expect(R.navRingProblems({ page: map('swiss', 'dark') })).toContain('nav-ring: ring on --nav-pick over sidebar: 2.08:1');
    expect(R.barProblems(map('studio', 'light'))).toContain('bar-line: --hx-panel-line on --hx-bg: 1.2826:1');
  });
  it('a new failure on a pair the look does not name is caught, beside a named one', () => {
    const s: State = { look: 'swiss', mode: 'dark', hl: '', charcoal: false };
    const t = R.withDecls(map('swiss', 'dark'), ['--nav-hover: #89b5ff']);
    const bad = R.lookProblems(t, 'dark', map(DEFAULT, 'dark')).filter((p) => !named(s).includes(R.pairOf(p)));
    expect(bad.join('\n')).toContain('nav-ring: ring on --nav-hover over sidebar: 1.00:1');
  });
});

describe('the floors are the exact shipped minimum, never lowered to admit a look', () => {
  const all = STATES.map((s) => ({ s, t: map(s.look, s.mode, s.hl), m: nav(s) }));
  /** A pinned floor equals the measured minimum to nine places (engines differ in the last digits, never more). */
  const exact = (floor: number, least: number, what: string) => expect(Math.abs(floor - least), `${what}: ${floor} against ${least}`).toBeLessThanOrEqual(R.EPS);
  it('SEL_FLOOR: the faintest current-row cue, per mode and ground, charcoal included', () => {
    for (const mode of MODES)
      for (const g of R.NAV_GROUND_NAMES) exact(R.SEL_FLOOR[mode][g], Math.min(...all.filter((x) => x.s.mode === mode).map((x) => R.selectionCue(x.m, g))), `${mode} ${g}`);
  });
  it('BAR_LINE_FLOOR: the faintest bar line Hoody draws, on the bar or the page under it', () => {
    const least = Math.min(...MODES.flatMap((m) => {
      const t = map(DEFAULT, m);
      return [R.barColour(t), colour(t, '--hx-bg')].map((u) => ratio(over(colour(t, '--hx-panel-line'), u), u));
    }));
    exact(R.BAR_LINE_FLOOR, least, 'bar line');
  });
  it('BOLD_STEP: 150, or the least bold step a shipped look draws', () => {
    const least = Math.min(...all.map(({ t }) => R.weight(t, '--fw-bold')! - R.weight(t, '--fw-medium')!));
    expect(R.BOLD_STEP).toBe(Math.min(150, least));
  });
  it('LINE_FLOOR: each hairline\'s faintest contrast on the page or the card as Hoody draws it, per mode', () => {
    for (const mode of MODES)
      for (const l of R.LINES) {
        exact(R.LINE_FLOOR[mode][l], Math.min(...all.filter((x) => x.s.mode === mode && x.s.look === DEFAULT).flatMap(({ t }) => R.PAGE_GROUNDS.map((g) => R.pairRatio(t, l, g)))), `${mode} ${l}`);
        // A look fainter than Hoody names the pair, and reaches only down to its own shipped measure; none is let in by
        // a lower floor.
        for (const { s, t } of all.filter((x) => x.s.mode === mode))
          for (const g of R.PAGE_GROUNDS) {
            const pair = `line: ${l} on ${g}`;
            const least = named(s).includes(pair) ? R.SHORTFALL_LEAST[`${s.look}/${s.mode}`]?.[pair] : R.LINE_FLOOR[mode][l];
            expect(least, `${keyOf(s)} names ${pair} with no reach`).toBeDefined();
            expect(R.pairRatio(t, l, g), `${keyOf(s)} ${s.hl} ${pair}`).toBeGreaterThanOrEqual(least! - R.EPS);
          }
      }
  });
  it('SHORTFALL_LEAST: each named hairline and washed ink reaches exactly its look\'s own shipped measure, and every one named has one', () => {
    let reached = 0;
    for (const [key, pairs] of Object.entries(R.SHORTFALLS))
      for (const pair of pairs.filter((p) => R.REACHED.test(p))) {
        expect(R.SHORTFALL_LEAST[key]?.[pair], `${key} ${pair}`).toBeDefined();
        reached++;
      }
    expect(reached).toBe(5);
    for (const [key, reach] of Object.entries(R.SHORTFALL_LEAST))
      for (const [pair, least] of Object.entries(reach)) {
        expect(R.SHORTFALLS[key], key).toContain(pair);
        exact(least, Math.min(...all.filter(({ s }) => `${s.look}/${s.mode}` === key).map(({ t }) => R.reachOf(t, pair)!)), `${key} ${pair}`);
      }
  });
  it('STACKED_LEAST: each named ink reaches exactly its look\'s least under the stacks it falls short on, no entry is idle, Hoody has none', () => {
    const seen = new Map<string, Map<string, number>>();
    for (const { s, t } of all) {
      const key = `${s.look}/${s.mode}`;
      for (const p of R.stackedProblems(t, map(DEFAULT, s.mode, s.hl), R.LOOK_STACKS)) {
        const pair = R.pairOf(p);
        const ink = /^stacked: (--[\w-]+) on /.exec(pair)![1]!;
        const m = seen.get(key) ?? new Map<string, number>();
        m.set(ink, Math.min(m.get(ink) ?? Infinity, R.reachOf(t, pair)!));
        seen.set(key, m);
      }
    }
    expect(Object.keys(R.STACKED_LEAST).sort()).toEqual([...seen.keys()].sort());
    expect(Object.keys(R.STACKED_LEAST).some((k) => k.startsWith(`${DEFAULT}/`))).toBe(false);
    for (const [key, inks] of Object.entries(R.STACKED_LEAST)) {
      expect(Object.keys(inks).sort(), key).toEqual([...seen.get(key)!.keys()].sort());
      for (const [ink, least] of Object.entries(inks)) exact(least, seen.get(key)!.get(ink)!, `${key} ${ink}`);
    }
  });
  it('STACKED_PAIRS: the stacks each shipped look falls short on are exactly the measured set, so an edit to a look that adds one fails here', () => {
    // STACKED_LEAST excuses by ink down to a reach; a look edit that adds a new short stack above that reach (a
    // stronger hover) would pass it silently. Count and sha256 (16 hex) of the sorted pairs, any highlight: none, every
    // shipped look meets every stack.
    const seen = new Map<string, Set<string>>();
    for (const { s, t } of all)
      for (const p of R.stackedProblems(t, map(DEFAULT, s.mode, s.hl), R.LOOK_STACKS)) {
        const key = `${s.look}/${s.mode}`;
        seen.set(key, (seen.get(key) ?? new Set<string>()).add(R.pairOf(p)));
      }
    const got = Object.fromEntries([...seen].sort().map(([k, v]) => [k, `${v.size} ${createHash('sha256').update([...v].sort().join('\n')).digest('hex').slice(0, 16)}`]));
    expect(got).toEqual({});
  });
  it('no shipped look names a stacked ink: a stacked shortfall is held in full for every look and any made theme', () => {
    expect(R.STACKED_LEAST).toEqual({});
    // Studio dark with a fainter muted text falls short under two presses, and nothing excuses it.
    const before = R.withDecls(map('studio', 'dark'), STUDIO_DARK_BEFORE);
    const pair = 'stacked: --hx-muted on --hx-press over --hx-press over --hx-raised';
    expect(R.reachOf(before, pair)).toBe(R.stackRatio(before, '--hx-muted', '--hx-press', '--hx-press', '--hx-raised'));
    expect(R.lookProblems(before, 'dark', map(DEFAULT, 'dark'))).toContain(`${pair}: 2.57:1 under 3.59:1`);
    expect(R.excused('studio/dark', before, `${pair}: 2.57:1 under 3.59:1`)).toBe(false);
    expect(R.excused('custom/dark', before, `${pair}: 2.57:1 under 3.59:1`)).toBe(false);
    // As shipped now, every stack meets its floor.
    expect(R.stackedProblems(map('studio', 'dark'), map(DEFAULT, 'dark'), R.LOOK_STACKS)).toEqual([]);
  });
  it('every look reads LOOK_STACKS, and a made theme reads all of MADE_STACKS, which holds them', () => {
    for (const o of R.LOOK_STACKS.outer) {
      expect(R.MADE_STACKS.outer, o).toContain(o);
      for (const g of R.LOOK_STACKS.grounds[o]!) expect(R.MADE_STACKS.grounds[o], `${o} ${g}`).toContain(g);
    }
    for (const i of R.LOOK_STACKS.inner) expect(R.MADE_STACKS.inner, i).toContain(i);
    for (const i of R.LOOK_STACKS.inks) expect(R.MADE_STACKS.inks, i).toContain(i);
    // this stack is one every look is judged on: Studio light's earlier grey falls short on it, as shipped it
    // does not
    const review = 'stacked: --hx-muted on --hx-press over --hx-selected over --hx-bg';
    const before = R.withDecls(map('studio', 'light'), STUDIO_LIGHT_BEFORE);
    expect(R.lookProblems(before, 'light', map(DEFAULT, 'light')).map(R.pairOf)).toContain(review);
    expect(R.lookProblems(map('studio', 'light'), 'light', map(DEFAULT, 'light')).map(R.pairOf)).not.toContain(review);
  });
  it('the reach is measured as the judge measures the pair', () => {
    const t = map(DEFAULT, 'dark');
    expect(R.reachOf(t, 'press: --hx-faint on --hx-press over --hx-raised')).toBe(R.pairRatio(t, '--hx-faint', '--hx-press', ['--hx-raised']));
    expect(R.reachOf(t, 'line: --hx-line on --hx-card')).toBe(R.pairRatio(t, '--hx-line', '--hx-card'));
    expect(R.reachOf(t, 'bar-line: --hx-panel-line on --hx-bg')).toBeNull();
    const pressed = R.surfaceProblems(R.withDecls(t, ['--hx-press: rgb(255 255 255 / 30%)']), 'dark').find((p) => R.pairOf(p) === 'press: --hx-faint on --hx-press over --hx-raised')!;
    expect(pressed).toContain(`${R.reachOf(R.withDecls(t, ['--hx-press: rgb(255 255 255 / 30%)']), 'press: --hx-faint on --hx-press over --hx-raised')!.toFixed(2)}:1`);
  });
  it('ACC_LEAN: the most the accent leans into the warning and the danger fill in any shipped look', () => {
    for (const s of ['--hx-warn-fill', '--hx-danger-fill'] as const)
      exact(R.ACC_LEAN[s], Math.max(...all.map(({ t }) => R.leanInto(colour(t, '--hx-acc'), colour(t, s)))), `accent into ${s}`);
  });
  it('BTN_OFF_PAINTED_FLOOR: the disabled primary as painted, at its opacity over the card, against the accent', () => {
    exact(R.BTN_OFF_PAINTED_FLOOR, Math.min(...all.map(({ t }) => deltaE(R.disabledPlate(t), colour(t, '--hx-acc')))), 'painted disabled plate against the accent');
  });
  it('BTN_OFF_PAINTED_PAGE_FLOOR: the same on the page a page header sits on, held to its own least', () => {
    exact(R.BTN_OFF_PAINTED_PAGE_FLOOR, Math.min(...all.map(({ t }) => deltaE(R.disabledPlate(t, '--hx-bg'), colour(t, '--hx-acc')))), 'painted disabled plate on the page against the accent');
    expect(R.disabledPlate(map(DEFAULT, 'light'))).toEqual(R.disabledPlate(map(DEFAULT, 'light'), '--hx-card'));
  });
  it('a Widget\'s body, a dialog layer and a footer bar: no shipped look paints the disabled plate nearer the accent than the card floor', () => {
    for (const g of R.OFF_CARD_FLOOR_GROUNDS)
      for (const { s, t } of all) expect(deltaE(R.disabledPlate(t, g), colour(t, '--hx-acc')), `${keyOf(s)} ${s.hl} ${g}`).toBeGreaterThanOrEqual(R.BTN_OFF_PAINTED_FLOOR - R.EPS);
  });
  it('WARM_CHROMA and ACC_WARN_FLOOR: the most chroma a ground keeps near danger or warning, the accent\'s least distance from warning', () => {
    const near = all.flatMap(({ t }) => {
      const hues = ['--hx-danger-fill', '--hx-warn-fill'].map((n) => oklch(colour(t, n))[2]);
      return R.WARM_GROUNDS.map((g) => oklch(over(colour(t, g), colour(t, '--hx-bg')))).filter(([, , h]) => hues.some((x) => hueGap(h, x) <= R.WARM_HUE)).map(([, c]) => c);
    });
    exact(R.WARM_CHROMA, Math.max(...near), 'ground chroma near danger or warning');
    // Measured over every look that does not name the pair; a named look falls short of it.
    const unnamed = all.filter(({ s }) => !named(s).includes('warm: --hx-acc against --hx-warn-fill'));
    expect(unnamed.length).toBeLessThan(all.length);
    exact(R.ACC_WARN_FLOOR, Math.min(...unnamed.map(({ t }) => deltaE(colour(t, '--hx-acc'), colour(t, '--hx-warn-fill')))), 'accent against warning');
  });
  it('BTN_OFF_OPACITY and BTN_OFF_FLOOR: the disabled primary as the shipped looks draw it', () => {
    const op = all.map(({ t }) => Number(resolve(t, 'var(--hx-btn-off-opacity)')));
    expect(R.BTN_OFF_OPACITY).toEqual({ least: Math.min(...op), most: Math.max(...op) });
    exact(R.BTN_OFF_FLOOR, Math.min(...all.map(({ t }) => deltaE(over(colour(t, '--hx-btn-off-plate'), colour(t, '--hx-card')), colour(t, '--hx-acc')))), 'disabled plate against the accent');
  });
  it('ACC_DANGER_FLOOR and OFF_OPACITY: what the shipped looks draw', () => {
    exact(R.ACC_DANGER_FLOOR, Math.min(...all.map(({ t }) => deltaE(colour(t, '--hx-acc'), colour(t, '--hx-danger-fill')))), 'accent against danger');
    const off = all.map(({ t }) => Number(resolve(t, 'var(--ctl-off-opacity)')));
    expect(R.OFF_OPACITY).toEqual({ least: Math.min(...off), most: Math.max(...off) });
  });
  it('FIXED_FLOOR: each fixed mark\'s least contrast and distance on the grounds, charcoal sidebar included', () => {
    for (const mark of R.FIXED_MARKS) {
      const ms = all.flatMap(({ t, m }) => [t, ...(m.side ? [m.side] : [])].flatMap((x) => R.MARK_GROUNDS.map((g) => R.fixedMarkMeasure(x, mark, g))));
      exact(R.FIXED_FLOOR[mark].ratio, Math.min(...ms.map((v) => v.ratio)), `${mark} contrast`);
      exact(R.FIXED_FLOOR[mark].distance, Math.min(...ms.map((v) => v.distance)), `${mark} distance`);
    }
  });
});

describe('the lists the look tests read', () => {
  it('name the pairs the kit draws', () => {
    expect(R.TINT_PAIRS).toEqual([['--hx-danger-text', '--hx-danger-t'], ['--hx-warn-text', '--hx-warn-t'], ['--hx-ok', '--hx-ok-t']]);
    expect(R.PAGE_GROUNDS).toEqual(['--hx-bg', '--hx-card']);
    expect(R.NOTICE_FILLS).toEqual(['--hx-notice-calm', '--hx-acc-soft', '--hx-notice-warn', '--hx-notice-danger', '--hx-notice-ok']);
    expect(R.LINE_FIELD_GROUNDS).toEqual(['--hx-bg', '--hx-card', '--card-body', '--hx-raised']);
    expect(R.BTN_PLATES).toEqual(['--hx-btn-plate', '--hx-btn-plate-hover', '--hx-btn-plate-press']);
    expect(R.BTN_INKS).toEqual(['--hx-btn-text', '--hx-btn-icon']);
    expect(R.ACC_PLATES).toEqual(['--hx-acc', '--hx-acc-hover', '--hx-acc-press']);
    expect(R.DANGER_PLATES).toEqual(['--hx-btn-plate', '--hx-btn-danger-hover']);
    expect(R.FRAMELESS_PLATES).toEqual(['--hx-btn-plate', '--hx-btn-plate-hover']);
    expect(R.SLOT_PAIRS).toEqual([
      ['--hx-do-text', '--hx-btn-plate'], ['--hx-do-text', '--hx-btn-plate-hover'], ['--hx-do-pressed', '--hx-btn-plate-press'],
      ['--hx-danger', '--hx-btn-plate-hover'], ['--hx-do-danger-pressed', '--hx-btn-plate-press'], ['--hx-ink', '--hx-btn-plate-press'],
    ]);
    expect(R.FRAME_GROUNDS).toEqual(['--hx-bg', '--hx-card', '--hx-raised', '--hx-fill']);
    expect(R.TOGGLE_PAIRS).toEqual([['--hx-tog-text', '--hx-tog-track'], ['--hx-tog-ink', '--hx-tog-track'], ['--hx-tog-ink', '--hx-tog-thumb']]);
    expect(R.RING_GROUNDS).toEqual(['--hx-bg', '--hx-card', '--hx-raised', '--hx-fill']);
    expect(R.ROW_GROUNDS).toEqual(['--hx-bg', '--hx-card', '--hx-raised', '--hx-hover', '--hx-selected']);
    expect(R.TEXT.length).toBe(22);
    for (const t of ['--hx-do-text', '--hx-do-pressed', '--hx-do-danger-pressed', '--hx-link']) expect(R.TEXT).toContain(t);
    expect(R.GROUNDS.length).toBe(10);
    expect(R.POP_TEXT).toEqual(['--hx-ink', '--hx-muted', '--hx-faint']);
    expect(R.POP_INKS).toEqual(['--hx-ink', '--hx-muted', '--hx-faint', '--hx-danger']);
    expect(R.DANGER_SOLID_PLATES).toEqual(['--hx-danger-solid', '--hx-danger-deep']);
    expect(R.PRESS_WASHES).toEqual(['--hx-press', '--hx-hover', '--hx-selected', '--pop-hover']);
    expect(R.PRESS_INKS).toEqual(['--hx-btn-text', '--hx-btn-icon', '--hx-ink', '--hx-muted', '--hx-faint', '--hx-danger', '--hx-link', '--hx-do-pressed', '--hx-do-text', '--hx-do-danger-pressed']);
    expect(R.OFF_GROUNDS).toEqual(['--hx-card', '--hx-bg', '--card-body', '--hx-raised', '--bar-bg']);
    expect(R.OFF_CARD_FLOOR_GROUNDS).toEqual(['--card-body', '--hx-raised', '--bar-bg']);
    expect(R.NAV_GROUND_PAINT).toEqual({ sidebar: '--hx-sidebar', computer: '--nav-machine-ground', bottom: '--bottom-nav-bg' });
    expect(R.PRESS_WASH_GROUNDS).toEqual({
      '--hx-press': ['--hx-bg', '--hx-card', '--hx-raised', '--pop-bg'],
      '--hx-hover': ['--hx-bg', '--hx-card', '--hx-raised'],
      '--hx-selected': ['--hx-bg', '--hx-card', '--hx-raised'],
      '--pop-hover': ['--pop-bg'],
    });
    expect(R.BAR_GHOST_PLATES).toEqual(['--hx-hover', '--hx-press', '--hx-btn-plate', '--hx-btn-plate-hover', '--hx-btn-plate-press']);
    expect(R.LINES).toEqual(['--hx-line', '--hx-line-2']);
    expect(R.WARM_GROUNDS).toEqual(['--hx-bg', '--hx-card', '--hx-sidebar', '--hx-raised']);
    // Every ground and plate the judges read is in OPAQUE.
    for (const g of [...R.GROUNDS, ...R.BTN_PLATES, ...R.ACC_PLATES, ...R.DANGER_PLATES, ...R.PLATE_GROUNDS, ...R.DANGER_SOLID_PLATES, '--hx-verdict-bg', '--hx-feature-bg', '--pop-bg', '--hx-sidebar', '--bottom-nav-bg'])
      expect(R.OPAQUE, g).toContain(g);
  });
  it('the band icons, the pressed ghost button and the destructive button are painted with the tokens the judge reads', () => {
    const read = (path: string) => readFileSync(join(import.meta.dirname, '..', ...path.split('/')), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const band = read('states/Band.module.css');
    expect(band).toMatch(/\n\.icon \{[^}]*color: var\(--hx-muted\);/);
    for (const [cls, icon, fill] of [['warn', '--hx-warn', '--hx-notice-warn'], ['danger', '--hx-danger', '--hx-notice-danger'], ['ok', '--hx-ok', '--hx-notice-ok']] as const) {
      expect(band, cls).toMatch(new RegExp(`\\n\\.${cls} \\.icon \\{[^}]*color: var\\(${icon}\\);`));
      expect(R.NOTICE_ICONS, cls).toContainEqual([icon, fill]);
      expect(band, cls).toContain(`var(${fill})`);
    }
    const btn = read('controls/Button.module.css');
    for (const t of ['--hx-danger-solid', '--hx-danger-deep', '--hx-danger-on', '--hx-press', '--hx-hover', '--hx-btn-off-opacity', '--hx-btn-off-plate']) expect(btn, t).toContain(`var(${t})`);
    // The disabled primary takes its plate and is drawn at its opacity in one rule (disabledPlate lays one over the other).
    expect(btn).toMatch(/\.primary:is\(\[data-disabled\], \[aria-disabled='true'\]\):not\(\[data-pending\]\) \{[^}]*--plate: var\(--hx-btn-off-plate\);[^}]*opacity: var\(--hx-btn-off-opacity\);/);
    // The top bar's dark ghost buttons: their label, and the ghost's and the frameless icon button's plates.
    expect(read('../shell/TopBar.module.css')).toMatch(/\.ask,\n\.parts \[data-hub-topbar-part='guide:links'\] \{\n {2}--ghost-text: var\(--hx-do-text\);/);
    // A ghost with words on a surface (data-acts) takes the secondary plate's own steps instead, through --words-plate-*.
    expect(btn).toMatch(/\n\.ghost\[data-pressed\] \{\n {2}--plate: var\(--words-plate-press, var\(--hx-press\)\);/);
    expect(btn).toMatch(/\n\.ghost:is\(\[data-hovered\], \[data-pressed\]\) \{[^}]*--plate: var\(--words-plate-hover, var\(--hx-hover\)\);/);
    for (const [step, t] of [['plate', '--hx-btn-plate'], ['plate-hover', '--hx-btn-plate-hover'], ['plate-press', '--hx-btn-plate-press']] as const) expect(btn, step).toContain(`--words-${step}: var(${t});`);
    // A place that shows no plate under an icon button (Copy under a message) says so through the same --words-plate-*.
    expect(btn).toMatch(/\[data-hovered\] \{\n {2}--plate: var\(--words-plate-hover, var\(--hx-btn-plate\)\);[^}]*color: var\(--ghost-text, var\(--hx-ink\)\);/);
    expect(btn).toMatch(/\[data-pressed\] \{\n {2}--plate: var\(--words-plate-press, var\(--hx-btn-plate-hover\)\);[^}]*color: var\(--ghost-text, var\(--hx-ink\)\);/);
    // Ask toggled on (pressed while its dock is open) takes the pressed plate; on a wide window the AI slot keeps a
    // plate of its own under it.
    expect(btn).toMatch(/\n\.button\.pressed:not\(\.iconOnly\) \{\n {2}--plate: var\(--hx-btn-plate-press\);/);
    expect(read('../shell/TopBar.tsx')).toContain('<Button literal variant="ghost" icon="sparkle" aria-label={askName} pressed={ask.isOpen}');
    expect(read('../shell/TopBar.module.css')).toMatch(/\n {2}\.assistant,\n {2}\.account > button \{[^}]*background: var\(--hx-btn-plate\);/);
    // The selected segment's thumb: its edge is a border over its own background (painted over the thumb).
    expect(read('controls/SegmentedControl.module.css')).toMatch(/\.segment\[data-selected\]::before \{[^}]*border: var\(--bw\) solid var\(--hx-tog-on-line\);\n {4}background: var\(--hx-tog-thumb\);/);
    // A destructive menu item keeps --hx-danger on its focused row; a link, a pressed text button and a pressed
    // destructive one are painted with the tokens TEXT and PRESS_INKS name.
    expect(read('overlays/Menu.module.css')).toMatch(/\n\.danger,\n\.danger \.lead,\n\.danger\[data-focused\] \.lead \{\n {2}color: var\(--hx-danger\);/);
    const link = read('controls/Link.module.css');
    for (const [rule, t] of [['.inline', '--hx-link'], ['.nav', '--hx-link'], ['.textButton.ink[data-pressed]', '--hx-do-pressed'], ['.textButton.danger[data-pressed]', '--hx-do-danger-pressed']] as const)
      expect(link, rule).toContain(`\n${rule} {\n  color: var(${t});`);
    // A text button in an action slot stands on the button plate's three steps, and so does an icon button of a setting
    // row's actions, in the page ink (SLOT_PAIRS).
    for (const [state, t] of [['', '--hx-btn-plate'], ['[data-hovered]', '--hx-btn-plate-hover'], ['[data-pressed]', '--hx-btn-plate-press']] as const) {
      const rule = (css: string, sel: string) => css.split(`\n${sel}${state} {`)[1]?.split('}')[0] ?? '';
      expect(rule(link, '.textButton:where([data-act-slot] > *)'), `text button${state}`).toContain(` background: var(${t});`);
      expect(rule(btn, '.iconOnly.ghost:not(.more, .toolbar, .inStrip):where([data-sg-actions] > *)'), `icon button${state}`).toContain(` --plate: var(${t});`);
    }
    // A menu item: focused on --pop-hover, pressed on --hx-press, both over the popover.
    const menu = read('overlays/Menu.module.css');
    expect(menu).toMatch(/\n\.item\[data-focused\] \{\n {2}background: var\(--pop-hover\);/);
    expect(menu).toMatch(/\n\.item\[data-pressed\] \{\n {2}background: var\(--hx-press\);/);
  });
  it('every size token is judged: every name with an -h or hit part, the touch floor and gap, the toggle box', () => {
    const sizes = [...map(DEFAULT, 'light').keys()].filter((k) => R.SIZE_NAME.test(k));
    expect(sizes.length).toBeGreaterThanOrEqual(55);
    for (const t of ['--hit-narrow', '--touch-gap', '--table-row-h', '--row-h-2line', '--touch-min', '--ctl-h']) expect(sizes, t).toContain(t);
    // The ones Hoody writes in a form that cannot be measured are held to Hoody's own text.
    expect(sizes.filter((t) => R.px(map(DEFAULT, 'light'), t) === null)).toEqual(UNMEASURED);
  });
  it('measures a length as the browser computes it', () => {
    const m = new Map([['--a', '40px'], ['--b', 'max(44px, var(--a))'], ['--c', 'calc(var(--a) + 2 * 4px)'], ['--d', '50%'], ['--e', '2rem'], ['--f', 'clamp(10px, 30px, 20px)']]);
    expect([R.px(m, '--a'), R.px(m, '--b'), R.px(m, '--c'), R.px(m, '--d'), R.px(m, '--e'), R.px(m, '--f')]).toEqual([40, 44, 48, null, 32, 20]);
  });
  it('measures clamp() with its floor first, a var() with space inside, and refuses what the browser refuses', () => {
    const m = new Map([['--a', '40px'], ['--n', '2']]);
    const at = (v: string) => R.lengthPx(m, v);
    expect(at('clamp(44px, 30px, 36px)')).toBe(44);
    expect(at('var( --a )')).toBe(40);
    expect(at('calc(var(--n) * 8px)')).toBe(16);
    expect(at('calc(10px / 2)')).toBe(5);
    expect(at('0')).toBe(0);
    for (const v of ['44', '20px + 24px', 'calc(10px + 2)', 'calc(10px * 2px)', 'calc(10px / 0)', 'max(0, 8px)', 'var(--n)', 'var(--a, 8px)', '(40px)', '44px 2px', '10vh'])
      expect(at(v), v).toBeNull();
  });
  it('a plain number multiplier may be a sum or a min, max or clamp of plain numbers', () => {
    const m = new Map([['--n', '2'], ['--a', '24px']]);
    const at = (v: string) => R.lengthPx(m, v);
    expect(at('calc(24px * (1 + 1))')).toBe(48);
    expect(at('calc(24px * max(1,2))')).toBe(48);
    expect(at('calc(24px * min(2, 3))')).toBe(48);
    expect(at('calc(24px * clamp(1, 2, 3))')).toBe(48);
    expect(at('calc(var(--a) * (var(--n) - 1) + 24px)')).toBe(48);
    // A plain number alone, or mixed with a length, is still no length.
    for (const v of ['calc(1 + 1)', 'max(1, 2)', 'clamp(1, 2, 3)', 'max(1px, 2)', 'calc(24px * (1 + 1px))', 'calc(24px * max(1, 2px))']) expect(at(v), v).toBeNull();
  });
  it('a var() stays its own tokens: never joined to a unit or a number written beside it', () => {
    const m = new Map([['--n', '44'], ['--a', '24px'], ['--np', 'var(--n)px'], ['--op', '+'], ['--z', '0']]);
    const at = (v: string) => R.lengthPx(m, v);
    for (const v of ['var(--n)px', 'var(--np)', 'calc(var(--np) + 4px)', 'var(--n)var(--n)px', '-var(--a)', 'calc(var(--a)var(--op)4px)']) expect(at(v), v).toBeNull();
    const control = new Map([['--n', '44'], ['--ctl-h', 'var(--n)px']]);
    expect(R.sizeProblems(control, new Map([['--ctl-h', '40px']]))).toEqual(["size: --ctl-h: not measurable (Hoody 40px)"]);
    // keeps: a var() inside arithmetic, an operator from a var() with space around it, a var() holding a lone 0.
    expect(at('calc(var(--n) * 1px)')).toBe(44);
    expect(at('calc(2*var(--a))')).toBe(48);
    expect(at('calc(var(--a) var(--op) 24px)')).toBe(48);
    expect(at('var(--z)')).toBe(0);
  });
  it('a var() is a reference only where it starts a function, never inside a dimension or another name', () => {
    const m = new Map([['--mul', '*'], ['--n', '2'], ['--a', '24px']]);
    const at = (v: string) => R.lengthPx(m, v);
    for (const v of ['calc(24pxvar(--mul) max(1,2))', 'calc(2var(--a))', 'calc(24px _var(--mul) 2)', 'calc(24px évar(--mul) 2)']) expect(at(v), v).toBeNull();
    // keeps: a reference after space, an operator, a bracket or another reference.
    expect(at('calc(24px var(--mul) max(1,2))')).toBe(48);
    expect(at('calc(24px*var(--n))')).toBe(48);
    expect(at('max(var(--a),20px)')).toBe(24);
    expect(at('calc((var(--a)) * var(--n))')).toBe(48);
  });
  it('a stray control character in a value is refused, never read as a gap', () => {
    const m = new Map([['--c', '44px\u0001'], ['--a', '24px']]);
    const at = (v: string) => R.lengthPx(m, v);
    for (const v of ['44px\u0001', '\u000144px', 'calc(24px \u0001+ 24px)', 'calc(24px + \u0001 24px)','var(--c)', 'calc(var(--a) + var(--c))']) expect(at(v), JSON.stringify(v)).toBeNull();
    // keeps: the same values without it.
    expect(at('44px')).toBe(44);
    expect(at('calc(24px + 24px)')).toBe(48);
  });
  it('+ and - inside a math function need white space on both sides, as the browser reads them', () => {
    const at = (v: string) => R.lengthPx(new Map(), v);
    for (const v of ['calc(24px+24px)', 'calc(24px +24px)', 'calc(24px+ 24px)', 'calc(24px-24px)', 'calc(24px- 4px)', 'calc(24px -4px)', 'max(24px, 20px+4px)'])
      expect(at(v), v).toBeNull();
    // keeps: spaced sums, a signed length after a spaced operator, any space around * and /, a line break as space.
    expect(at('calc(24px + 24px)')).toBe(48);
    expect(at('calc(24px - -4px)')).toBe(28);
    expect(at('calc(24px\n+\t24px)')).toBe(48);
    expect(at('calc(2*24px)')).toBe(48);
    expect(at('calc(96px/2)')).toBe(48);
    expect(at('max(24px, 20px + 28px)')).toBe(48);
  });
});

describe('the size floors hold under every condition and every highlight', () => {
  it('the conditions tokens.css sets sizes under', () => {
    expect(CONDITIONS).toContain('@media (pointer: coarse)');
    expect(CONDITIONS).toContain('@media (width < 600px)');
  });
  for (const look of LOOK_NAMES)
    for (const mode of MODES)
      it(lookLabel(look, `${mode}: no size under Hoody's, at rest and under each condition, under each highlight`), () => {
        for (const hl of ['', ...HIGHLIGHTS]) {
          expect(R.sizeProblems(map(look, mode, hl), map(DEFAULT, mode, hl)), hl).toEqual([]);
          for (const c of CONDITIONS) expect(R.sizeProblems(tokenMapUnder(look, mode, hl, c), tokenMapUnder(DEFAULT, mode, hl, c), c), `${hl} ${c}`).toEqual([]);
        }
      });
  it('a condition sets its tokens over a look as the browser does, and leaves the others as they are', () => {
    const coarse = '@media (pointer: coarse)';
    const set = new Set(TOKEN_CONDITIONS.filter((b) => b.chain[0] === coarse).flatMap((b) => b.decls.map((d) => d.slice(0, d.indexOf(':')).trim())));
    for (const look of LOOK_NAMES)
      for (const hl of ['', ...HIGHLIGHTS]) {
        const rest = map(look, 'light', hl);
        const under = tokenMapUnder(look, 'light', hl, coarse);
        expect(R.px(under, '--ctl-h'), look).toBe(44);
        for (const [k, v] of rest) if (!set.has(k)) expect(under.get(k), `${look} ${hl} ${k}`).toBe(v);
      }
  });
});

describe('what the rules read today', () => {
  it('the top bar ground is the card until the bar reads a ground of its own', () => {
    for (const mode of MODES) expect(R.barGround(map(DEFAULT, mode))).toBe(map(DEFAULT, mode).has('--hx-topbar-bg') ? '--hx-topbar-bg' : '--hx-card');
  });
  it('the selected segment edge is the token the thumb is framed with, over the thumb fill', () => {
    const seg = readFileSync(join(import.meta.dirname, '..', 'controls', 'SegmentedControl.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(seg).toContain(`border: var(--bw) solid var(${R.SEGMENT_EDGE});`);
    expect(seg).toMatch(/background:\s*var\(--hx-tog-thumb\);/);
    expect(map(DEFAULT, 'light').has(R.SEGMENT_EDGE)).toBe(true);
  });
});

// Each case is a look that breaks one rule: the judge must name it.
describe('a look that breaks a rule is caught', () => {
  const css = (decls: string) => `:root[data-hx-look="x"] { ${decls} } :root[data-hx-look="x"][data-hx-theme="dark"] { --hx-ink: #eeeeee; }`;
  const x = (decls: string) => tokenMap('x', 'light', '', css(decls));
  const hoody = map(DEFAULT, 'light');
  const clean = x('');
  const all = (decls: string) => R.lookProblems(x(decls), 'light', hoody).join('\n');
  /** The planted look is Hoody's map: it falls short only where Hoody's own entry names, down to its reach. */
  const hoodyNamed = (ps: string[]) => ps.filter((p) => !R.excused(`${DEFAULT}/light`, clean, p));
  it('the planted look starts clean but for what Hoody names', () => expect(hoodyNamed(R.lookProblems(clean, 'light', hoody))).toEqual([]));
  it('a band fill the colour of its words, a tint under its text', () => {
    expect(all('--hx-notice-danger: var(--hx-notice-text);')).toContain('band: --hx-notice-text on --hx-notice-danger over --hx-card');
    expect(all('--hx-warn-t: var(--hx-warn-text);')).toContain('band: --hx-warn-text on --hx-warn-t over --hx-bg');
    expect(all('--ctl-line-field: var(--hx-card);')).toContain('band: --ctl-line-field on --hx-card');
  });
  it('a button label on its plate, a frame on its ground, a pressed step that does not change', () => {
    expect(all('--hx-btn-text: var(--hx-btn-plate);')).toContain('plate: --hx-btn-text on --hx-btn-plate');
    expect(all('--hx-btn-line: var(--hx-card);')).toContain('plate: --hx-btn-line on --hx-card');
    expect(all('--hx-btn-plate-press: var(--hx-btn-plate-hover);')).toContain('plate: --hx-btn-plate-hover and --hx-btn-plate-press are one colour');
  });
  it('a text button\'s words on the plate it takes in an action slot, step by step', () => {
    for (const [ink, plate] of R.SLOT_PAIRS) expect(all(`${ink}: var(${plate});`), `${ink} on ${plate}`).toContain(`plate: ${ink} on ${plate}: 1.00:1`);
  });
  it('warning the hue of danger', () => expect(all('--hx-warn-fill: var(--hx-danger-fill);')).toContain('status: --hx-warn-fill hue past --hx-danger-fill'));
  it('a segment edge the colour of the thumb it frames, read on the track alone it would pass', () => {
    const frame = all('--hx-tog-on-line: #000000; --hx-tog-thumb: #000000; --hx-tog-track: #ffffff;');
    expect(frame).toContain('segment: --hx-tog-on-line on --hx-tog-thumb: 1.00:1');
    expect(frame).not.toContain('on --hx-tog-track');
    expect(all('--hx-tog-on-line: var(--hx-tog-track);')).toContain('segment: --hx-tog-on-line on --hx-tog-track: 1.00:1');
  });
  it('a transparent current-row plate erases the count digits and the dot border', () => {
    const bad = all('--nav-pick: transparent;');
    expect(bad).toContain('nav: current count --nav-pick on --nav-pick-ink over sidebar');
    expect(bad).toContain('nav: current dot border --nav-pick against --nav-pick-ink over bottom');
  });
  it('resting counts and dots: the unread digits, the bar\'s knockouts, the rail dots', () => {
    expect(all('--hx-on-ink: var(--hx-ink);')).toContain('nav: --hx-on-ink on --hx-ink over sidebar');
    expect(all('--bottom-nav-bg: #d0d0d0;')).toContain('nav: More dot border --bottom-nav-bg against --hx-muted-fill');
    expect(all('--nav-ink: var(--hx-sidebar);')).toContain('nav: rail dot border sidebar against --nav-ink');
    expect(all('--nav-muted: var(--hx-sidebar);')).toContain('nav: --nav-muted on sidebar');
  });
  it('a navigation focus ring in the sidebar colour, as the ring or as --nav-focus', () => {
    expect(all('--focus-ring-inset: inset 0 0 0 2px var(--hx-sidebar);')).toContain('nav-ring: ring on sidebar: 1.00:1');
    expect(all('--nav-focus: var(--hx-sidebar);')).toContain('nav-ring: --nav-focus on sidebar: 1.00:1');
  });
  it('the charcoal sidebar is judged inside the sidebar only, its computer group on its own plate', () => {
    const t = map(DEFAULT, 'light');
    // As it was, with no plate of its own: the group stood on the card mixed half and half with the charcoal, a mid grey
    // under the light ring.
    const asWas = CHARCOAL.filter((d) => !d.startsWith('--nav-machine-ground:'));
    const bad = R.navRingProblems({ page: t, side: R.withDecls(t, asWas) }).join('\n');
    expect(bad).toContain('nav-ring: ring on computer');
    expect(bad).not.toContain('over bottom');
    expect(R.navRingProblems({ page: t, side: R.withDecls(t, CHARCOAL) })).toEqual([]);
  });
  it("the computer group's running dot: the page's light-page green on the charcoal plate, passed in the palette's own", () => {
    const t = map(DEFAULT, 'light');
    // As frozen2b drew it: Hoody's --hx-ok on the charcoal plate.
    const asWas = CHARCOAL.filter((d) => !d.startsWith('--nav-live:'));
    expect(R.navProblems({ page: t, side: R.withDecls(t, asWas) })).toContain('nav: running dot on computer: 1.82:1');
    expect(R.navProblems({ page: t, side: R.withDecls(t, CHARCOAL) }).filter((p) => p.startsWith('nav: running dot'))).toEqual([]);
    // Without the palette the page's own green on the page's group.
    expect(R.navProblems({ page: t }).filter((p) => p.startsWith('nav: running dot'))).toEqual([]);
  });
  it('a current row with no colour cue', () => {
    expect(all('--nav-pick: var(--hx-sidebar); --nav-pick-bar: transparent; --nav-pick-line: transparent; --bottom-nav-bg: var(--hx-sidebar);')).toContain('selection: current row on sidebar: 1.0000:1');
    // A plate a hair off white sits 0.001 under the floor: an exact floor catches it, a rounded one would not.
    expect(R.selectionProblems({ page: R.withDecls(hoody, ['--nav-pick: #fcfcfc']) }, 'light').join('\n')).toContain('selection: current row on sidebar: 1.3500:1');
  });
  it('a current row no heavier than a resting one', () => expect(all('--fw-bold: var(--fw-medium);')).toContain('weight: --fw-bold over --fw-medium: 0 under 110'));
  it('the top bar: its rendered focus ring, its ground over the page, its line', () => {
    expect(all('--focus-ring: 0 0 0 2px var(--ring-gap), 0 0 0 4px var(--hx-card);')).toContain('bar: focus ring against its gap: 1.00:1');
    expect(all('--ring-gap: var(--hx-focus);')).toContain('bar: focus ring against its gap: 1.00:1');
    expect(R.barProblems(R.withDecls(map(DEFAULT, 'dark'), ['--hx-topbar-bg: transparent'])).join('\n')).not.toContain('--hx-ink on --hx-topbar-bg');
    expect(R.barColour(R.withDecls(map(DEFAULT, 'dark'), ['--hx-topbar-bg: transparent']))).toEqual(colour(map(DEFAULT, 'dark'), '--hx-bg'));
    expect(all('--hx-topbar-bg: #111111;')).toContain('bar: --hx-ink on --hx-topbar-bg');
    expect(all('--hx-panel-line: var(--hx-card);')).toContain('bar-line: --hx-panel-line on --hx-topbar-bg: 1.0000:1');
  });
  it("a menu row held down stands off the focused one: DISTINCT_SHARE of Hoody's step on the popover, or the look's own reading named here", () => {
    const heldStep = (t: ReturnType<typeof map>) => {
      const pop = colour(t, '--pop-bg');
      return ratio(over(colour(t, '--hx-press'), pop), over(colour(t, '--pop-hover'), pop));
    };
    /** The shipped looks under that share, each at its exact reading: an edit that narrows one fails. */
    const NAMED: Readonly<Record<string, number>> = { 'aurora/light': 1.0342891594874164, 'console/light': 1.0414984801681586, 'fresh/light': 1.0478016186438912 };
    const need = (mode: Mode) => 1 + R.DISTINCT_SHARE * (heldStep(map(DEFAULT, mode)) - 1);
    const short: Record<string, number> = {};
    for (const look of LOOK_NAMES) for (const mode of MODES) {
      const s = heldStep(map(look, mode));
      if (s < need(mode)) short[`${look}/${mode}`] = s;
    }
    expect(Object.keys(short).sort()).toEqual(Object.keys(NAMED).sort());
    for (const [k, v] of Object.entries(NAMED)) expect(short[k], k).toBeCloseTo(v, 9);
    // Swiss light with its focused row on the selected wash again: the two rows look the same.
    expect(heldStep(R.withDecls(map('swiss', 'light'), ['--pop-hover: var(--hx-selected)']))).toBeLessThan(need('light'));
  });
  it('the accent edge (a waiting card\'s side bar) reads 3:1 on the card and the page in every dark look', () => {
    const least = (t: ReturnType<typeof map>) => Math.min(...['--hx-card', '--hx-bg'].map((g) => ratio(colour(t, '--hx-acc-edge'), over(colour(t, g), colour(t, '--hx-bg')))));
    for (const look of LOOK_NAMES) expect(least(map(look, 'dark')), look).toBeGreaterThanOrEqual(3);
    // The card draws it. Its bar on a phone is one plate with the message box and has no side bar.
    expect(readFileSync(join(import.meta.dirname, '..', 'agent', 'Conversation.module.css'), 'utf8')).toContain('\n  border-inline-start: var(--bw-notice) solid var(--hx-acc-edge);');
    // Swiss dark with its light edge: the bar all but vanishes.
    expect(least(R.withDecls(map('swiss', 'dark'), ['--hx-acc-edge: #850067']))).toBeLessThan(3);
  });
  it('a pressed state that vanishes, an accent that is danger, a disabled control drawn solid', () => {
    expect(all('--hx-press: transparent;')).toContain('distinct-step: --hx-press against --hx-card: 1.000:1');
    expect(all('--hx-hover: transparent;')).toContain('distinct-step: --hx-hover against --hx-card: 1.000:1');
    expect(all('--hx-acc: var(--hx-danger-fill);')).toContain('distinct-role: --hx-acc against --hx-danger-fill: 0.0000');
    expect(all('--hx-link: var(--hx-danger-fill);')).toContain('distinct-role: --hx-link hue against --hx-danger-fill: 0°');
    expect(all('--ctl-off-opacity: 1;')).toContain('disabled: --ctl-off-opacity: 1 outside 0.5..0.5');
  });
  it('a sidebar the colour of a realm, a card the brand yellow', () => {
    expect(all('--hx-sidebar: var(--hx-r-red); --nav-text: #000000; --nav-muted: #000000;')).toContain('fixed: --hx-r-red contrast on --hx-sidebar');
    expect(all('--hx-card: var(--hx-brand-yellow);')).toContain('fixed: --hx-brand-yellow distance on --hx-card');
  });
  it('a size token lowered, made unmeasurable, or a target sized at 1px', () => {
    expect(all('--ctl-h: 36px;')).toContain("size: --ctl-h: 36px under Hoody's 40px");
    expect(all('--hit-narrow: 1px;')).toContain('size: --hit-narrow: 1px under');
    expect(all('--table-row-h: 1px;')).toContain("size: --table-row-h: 1px under Hoody's 44px");
    expect(all('--row-h: 50%;')).toContain('size: --row-h: not measurable (Hoody 36px)');
  });
  it('a highlight rule that lowers a size under a coarse pointer, where it outranks the condition', () => {
    const coarse = '@media (pointer: coarse)';
    const under = (sel: string) => R.sizeProblems(tokenMapUnder('x', 'light', 'mint', coarse, `${css('')} ${sel} { --ctl-h: 40px; }`), tokenMapUnder(DEFAULT, 'light', 'mint', coarse), coarse);
    // Naming the theme too, the rule outranks the condition's copy (kit/looks.after.css): the coarse pointer gets 40px.
    expect(under(':root[data-hx-look="x"][data-hx-theme="light"][data-hx-hl="mint"]')).toContain("size: --ctl-h under @media (pointer: coarse): 40px under Hoody's 44px");
    // A look and highlight rule ties the copy and loses to it by order: the coarse pointer keeps 44px.
    expect(under(':root[data-hx-look="x"][data-hx-hl="mint"]').join('\n')).not.toContain('--ctl-h under');
    // A block the look writes under the condition itself, naming the theme and the highlight.
    const own = `${css('')} @media (pointer: coarse) { :root[data-hx-look="x"][data-hx-theme="light"][data-hx-hl="mint"] { --ctl-h: 40px; } }`;
    expect(R.sizeProblems(tokenMapUnder('x', 'light', 'mint', coarse, own), tokenMapUnder(DEFAULT, 'light', 'mint', coarse), coarse)).toContain("size: --ctl-h under @media (pointer: coarse): 40px under Hoody's 44px");
  });
  it('a see-through ground or plate, a see-through label or frame', () => {
    expect(all('--hx-card: rgb(255 255 255 / 50%);')).toContain('opaque: --hx-card: alpha 0.50');
    expect(all('--hx-tog-text: rgb(0 0 0 / 5%);')).toContain('toggle: --hx-tog-text on --hx-tog-track');
    expect(all('--hx-btn-text: rgb(0 0 0 / 5%);')).toContain('plate: --hx-btn-text on --hx-btn-plate');
    expect(all('--hx-btn-line: transparent;')).toContain('plate: --hx-btn-line on --hx-card');
  });
  it('a Verdict tint lost on its plate, a popover row too light, a destructive label on its own plate', () => {
    expect(all('--hx-acc: #1e3a8a; --hx-mark-needs-edge: transparent;')).toContain('verdict: --hx-verdict-good on --hx-verdict-bg');
    const dk = (decls: string) => R.lookProblems(tokenMap('x', 'dark', '', `:root[data-hx-look="x"][data-hx-theme="dark"] { ${decls} }`), 'dark', map(DEFAULT, 'dark')).join('\n');
    expect(dk('--hx-hover: rgb(255 255 255 / 22%);')).toContain('popover: --hx-muted on --pop-hover over --pop-bg');
    expect(dk('--hx-verdict-bg: transparent;')).toContain('verdict: --hx-verdict-bg deeper than --hx-bg');
    expect(all('--hx-danger-on: var(--hx-danger-solid);')).toContain('danger-solid: --hx-danger-on on --hx-danger-solid: 1.00:1');
    expect(all('--hx-on-warn: var(--hx-warn-fill);')).toContain('track: .tone_warn .node --hx-on-warn on --hx-warn-fill');
  });
  it('a pressed wash the colour of the label, a band icon on its own colour, the sidebar ink on its hover', () => {
    expect(all('--hx-press: var(--hx-btn-text);')).toContain('press: --hx-btn-text on --hx-press over --hx-bg');
    expect(all('--hx-notice-danger: var(--hx-danger-fill);')).toContain('notice-icon: --hx-danger on --hx-notice-danger over --hx-bg');
    expect(all('--hx-notice-warn: var(--hx-warn-fill);')).toContain('notice-icon: --hx-warn on --hx-notice-warn over --hx-bg');
    expect(all('--nav-ink: #000000; --nav-hover: #000000;')).toContain('nav: --nav-ink on --nav-hover over sidebar');
    expect(all('--nav-hover: var(--nav-muted);')).toContain('nav: --nav-muted on --nav-hover over bottom');
  });
  it('hairlines that vanish, grounds the colour of a danger or warning band, an accent the warning colour', () => {
    expect(all('--hx-line: transparent;')).toContain('line: --hx-line on --hx-bg: 1.0000:1');
    expect(all('--hx-line-2: transparent;')).toContain('line: --hx-line-2 on --hx-card: 1.0000:1');
    expect(all('--hx-card: #ffeae5;')).toContain('warm: --hx-card chroma near danger or warning');
    expect(all('--hx-sidebar: #33250e; --nav-text: #ffffff; --nav-muted: #ffffff;')).toContain('warm: --hx-sidebar chroma near danger or warning');
    expect(R.warmProblems(R.withDecls(map(DEFAULT, 'dark'), ['--hx-bg: #411e18'])).join('\n')).toContain('warm: --hx-bg chroma near danger or warning');
    expect(all('--hx-acc: var(--hx-warn-fill);')).toContain('warm: --hx-acc against --hx-warn-fill: 0.0000');
    // Paper dark's own accent, laid into another look, is caught: its name excuses Paper dark alone.
    expect(R.warmProblems(R.withDecls(map(DEFAULT, 'dark'), ['--hx-acc: #e3a080', '--hx-warn-fill: #edab64']))).toContain('warm: --hx-acc against --hx-warn-fill: 0.0520 under 0.0788');
    expect(R.SHORTFALLS['paper/dark']).toContain('warm: --hx-acc against --hx-warn-fill');
  });
  it('a disabled primary drawn solid, or in the live accent', () => {
    expect(all('--hx-btn-off-opacity: 1;')).toContain('disabled: --hx-btn-off-opacity: 1 outside 0.5..0.5');
    expect(all('--hx-btn-off-plate: var(--hx-acc);')).toContain('disabled: --hx-btn-off-plate against --hx-acc: 0.0000');
  });
  it('a disabled primary whose plate, drawn at its opacity over the card, is the live accent', () => {
    // Half of this violet over white is the lilac highlight's own accent: the plate alone stands apart, the painted one does not.
    const t = tokenMap('x', 'light', 'lilac', css('--hx-btn-off-plate: #8951ff;'));
    const bad = R.lookProblems(t, 'light', map(DEFAULT, 'light', 'lilac')).join('\n');
    expect(bad).toContain('disabled: --hx-btn-off-plate as painted against --hx-acc: 0.0000');
    expect(bad).not.toContain('disabled: --hx-btn-off-plate against --hx-acc');
  });
  it('see-through muted text and marks are laid over the row they sit on', () => {
    expect(all('--hx-muted: rgb(0 0 0 / 56%); --hx-selected: rgb(0 0 0 / 20%);')).toContain('muted: --hx-muted on --hx-selected: 4.31:1');
    expect(R.mutedMarksLaid(x('--hx-muted-fill: rgb(0 0 0 / 10%);'))).toContain('muted: --hx-muted-fill on --hx-selected: 1.25:1');
  });
  it('the muted pairs are also read as first judged, unlaid, in light: laying a see-through colour can raise its contrast', () => {
    // A see-through cyan over a see-through red row reads 3.00:1 laid but 2.78:1 as first judged; each reading fails
    // on its own, so the look is refused.
    const a = '--hx-selected: rgb(0 200 200 / 45%); --hx-muted-fill: rgb(255 0 0 / 80%);';
    expect(R.mutedMarksLaid(x(a))).toEqual([]);
    expect(R.mutedMarks(x(a))).toEqual(['muted: --hx-muted-fill on --hx-selected: 2.78:1']);
    expect(all(a)).toContain('muted: --hx-muted-fill on --hx-selected: 2.78:1');
    expect(R.madeProblems(x(a), 'light', hoody).join('\n')).toContain('muted: --hx-muted-fill on --hx-selected: 2.78:1');
    // A see-through row with no paint: a red muted text laid over the cyan card.
    const b = '--hx-card: #00ffff; --hx-selected: rgb(0 0 0 / 0%); --hx-hover: rgb(0 0 0 / 0%); --hx-muted: rgb(230 0 0 / 80%);';
    expect(all(b)).toContain('muted: --hx-muted on --hx-selected: 3.84:1');
    // Swiss light, with two sets of values that fall short.
    const swiss = (decls: string[]) => R.madeProblems(R.withDecls(map('swiss', 'light'), decls), 'light', hoody).join('\n');
    expect(swiss(['--hx-muted-fill: rgb(255 0 102 / 95%)', '--hx-selected: rgb(0 255 0 / 60%)'])).toContain('muted: --hx-muted-fill on --hx-selected: 2.95:1');
    expect(swiss(['--hx-muted: rgb(200 0 90 / 90%)', '--hx-selected: rgb(0 255 0 / 60%)', '--hx-press: rgb(0 0 0 / 8%)'])).toContain('muted: --hx-muted on --hx-selected: 4.46:1');
  });
  describe('dark rows and the popover keep their muted and faint text under every wash', () => {
    const dark = map(DEFAULT, 'dark');
    const dk = (decls: string) => R.lookProblems(tokenMap('x', 'dark', '', `:root[data-hx-look="x"][data-hx-theme="dark"] { ${decls} }`), 'dark', dark).join('\n');
    it('a selected row', () => {
      const bad = dk('--hx-selected: rgb(255 255 255 / 22%);');
      expect(bad).toContain('muted: --hx-muted on --hx-selected: 3.41:1');
      expect(bad).toContain('press: --hx-muted on --hx-selected over --hx-card: 3.41:1');
      expect(bad).toContain('press: --hx-faint on --hx-selected over --hx-card: 3.04:1');
    });
    it('a hovered row whose popover keeps a wash of its own', () => {
      const bad = dk(`--hx-hover: rgb(255 255 255 / 20%); --pop-hover: ${dark.get('--hx-hover')};`);
      expect(bad).toContain('press: --hx-muted on --hx-hover over --hx-card: 3.64:1');
      expect(bad).toContain('press: --hx-faint on --hx-hover over --hx-card: 3.25:1');
      // the popover's own wash reads as it ships under the single-wash judge; laid inside the strong hover it is a
      // stack, read by the stacked judge
      expect(bad).not.toMatch(/^press: .* on --pop-hover/m);
      expect(bad).toMatch(/^stacked: --hx-muted on --pop-hover over --hx-hover over --hx-card: /m);
    });
    it('a pressed menu item', () => expect(dk('--hx-press: rgb(255 255 255 / 40%);')).toContain('press: --hx-muted on --hx-press over --pop-bg'));
    it('a popover focus wash the colour of a ghost label', () => expect(dk('--pop-hover: var(--hx-btn-text);')).toContain('press: --hx-btn-text on --pop-hover over --pop-bg: 1.00:1'));
  });
  it('the top bar\'s dark ghost label on its pressed wash and its narrow-window plates', () => {
    expect(all('--hx-do-text: #666666; --hx-press: #aaaaaa;')).toContain('bar: --hx-do-text on --hx-press over --hx-topbar-bg: 2.47:1');
    expect(all('--hx-do-text: var(--hx-btn-plate-hover);')).toContain('bar: --hx-do-text on --hx-btn-plate-hover over --hx-topbar-bg: 1.00:1');
    expect(all('--hx-do-text: #999999;')).toContain('text: --hx-do-text on --hx-bg');
  });
  describe('a shipped look changed in one place is caught there', () => {
    const swiss = (decls: string[]) => R.withDecls(map('swiss', 'light'), decls);
    it('Ask toggled on, and Ask pressed on the AI slot\'s own plate', () => {
      expect(R.barProblems(swiss(['--hx-do-text: #444444', '--hx-btn-plate-press: #767676']))).toContain('bar: --hx-do-text on --hx-btn-plate-press over --hx-topbar-bg: 2.14:1');
      expect(R.barProblems(swiss(['--hx-btn-plate: #d0d0d0', '--hx-press: rgb(0 0 0 / 20%)', '--hx-do-text: #404040']))).toContain('bar: --hx-do-text on --hx-press over --hx-btn-plate over --hx-topbar-bg: 4.28:1');
    });
    it('a segment edge painted over the thumb, against the lines of an overlapping shadow', () => {
      expect(R.markProblems(swiss(['--hx-tog-on-line: rgb(0 0 0 / 52%)', '--sh-tog: 0 1px 0 rgb(0 0 0 / 8%), 0 2px 0 rgb(0 0 0 / 8%)']))).toContain('segment: --hx-tog-on-line on --sh-tog: 2.59:1');
    });
    it('a disabled primary on the page that is the live accent there', () => {
      const t = R.withDecls(map('console', 'light'), ['--hx-bg: #e8e6ff', '--hx-btn-off-plate: #a06aff', '--hx-acc: #c4a8ff']);
      // The footer bar is drawn from the page's colour in this look, so it is named there too.
      expect(R.disabledPrimaryProblems(t)).toEqual([
        'disabled: --hx-btn-off-plate as painted on --hx-bg against --hx-acc: 0.0000 under 0.0548',
        'disabled: --hx-btn-off-plate as painted on --bar-bg against --hx-acc: 0.0253 under 0.0326',
      ]);
    });
    it('a disabled primary on a Widget\'s body, a dialog or a footer bar that is the live accent there', () => {
      expect(R.disabledPrimaryProblems(swiss(['--card-body: #d8d8d8', '--hx-btn-off-plate: #b078fe', '--hx-acc: #c4a8eb']))).toContainEqual(expect.stringMatching(/^disabled: --hx-btn-off-plate as painted on --card-body against --hx-acc: 0\.0\d{3} under 0\.0326$/));
      const dialog = swiss(['--hx-card: #ffffff', '--hx-bg: #ffffff', '--hx-raised: #cfd5ff', '--bar-bg: #cfd5ff', '--hx-btn-off-plate: #6a7bff', '--hx-acc: #9ca8ff']);
      const bad = R.disabledPrimaryProblems(dialog).map(R.pairOf);
      expect(bad).toContain('disabled: --hx-btn-off-plate as painted on --hx-raised against --hx-acc');
      expect(bad).toContain('disabled: --hx-btn-off-plate as painted on --bar-bg against --hx-acc');
    });
    it('a text button\'s dark colour and its pressed destructive colour under a wash', () => {
      expect(R.surfaceProblems(swiss(['--hx-do-danger-pressed: rgb(210 35 35)']), 'light').map(R.pairOf)).toContain('press: --hx-do-danger-pressed on --hx-press over --hx-bg');
      expect(R.surfaceProblems(swiss(['--hx-do-text: #5a5a5a', '--hx-selected: rgb(0 0 0 / 24%)']), 'light').map(R.pairOf)).toContain('press: --hx-do-text on --hx-selected over --hx-bg');
    });
    it('a destructive menu item on its focused or pressed row', () => {
      expect(R.surfaceProblems(swiss(['--pop-hover: rgb(0 0 0 / 23%)']), 'light')).toContain('popover: --hx-danger on --pop-hover over --pop-bg: 4.33:1');
      expect(R.surfaceProblems(swiss(['--hx-press: rgb(0 0 0 / 23%)']), 'light')).toContain('press: --hx-danger on --hx-press over --hx-bg: 4.33:1');
    });
    it('a link and a pressed text button in a selected row, a pressed destructive text button that vanishes', () => {
      expect(R.surfaceProblems(swiss(['--hx-link: #6868aa']), 'light')).toContain('press: --hx-link on --hx-selected over --hx-bg: 4.04:1');
      expect(R.surfaceProblems(swiss(['--hx-do-text: #464646']), 'light')).toContain('press: --hx-do-pressed on --hx-selected over --hx-bg: 4.25:1');
      expect(R.textOnGrounds(swiss(['--hx-do-danger-pressed: var(--hx-card)']))).toContain('text: --hx-do-danger-pressed on --hx-card: 1.00:1');
    });
    it('a named washed ink drawn fainter than its look ships is not excused by the name, under any highlight', () => {
      for (const hl of ['', ...HIGHLIGHTS]) {
        const t = R.withDecls(map(DEFAULT, 'light', hl), ['--hx-press: rgb(0 0 0 / 42%)']);
        const bad = R.surfaceProblems(t, 'light').filter((p) => !R.excused(`${DEFAULT}/light`, t, p));
        expect(bad.join('\n'), hl).toContain('press: --hx-faint on --hx-press over --hx-bg: 1.84:1');
        const shipped = map(DEFAULT, 'light', hl);
        expect(R.surfaceProblems(shipped, 'light').filter((p) => !R.excused(`${DEFAULT}/light`, shipped, p)), hl).toEqual([]);
      }
    });
  });
  it('an accent of warning\'s own orange, though far from the warning fill in lightness', () => {
    const bad = all('--hx-acc: #ffa700;');
    expect(bad).toContain('warm: --hx-acc leans into --hx-warn-fill: 0.1706 over 0.1017');
    expect(bad).not.toContain('warm: --hx-acc against --hx-warn-fill');
    expect(all('--hx-acc: var(--hx-danger-text);')).toContain('warm: --hx-acc leans into --hx-danger-fill');
    expect(R.leanInto(colour(hoody, '--hx-ink'), colour(hoody, '--hx-warn-fill'))).toBeLessThan(1e-6);
  });
  it('a named hairline drawn fainter than its look ships is not excused by the name, under any highlight', () => {
    for (const hl of ['', ...HIGHLIGHTS]) {
      const t = R.withDecls(map('console', 'dark', hl), ['--hx-line-2: rgb(255 255 255 / 1%)']);
      const bad = R.lookProblems(t, 'dark', map(DEFAULT, 'dark', hl)).filter((p) => !R.excused('console/dark', t, p));
      expect(bad.join('\n'), hl).toContain('line: --hx-line-2 on --hx-bg: 1.0166:1');
      // As shipped, the same name excuses it.
      const shipped = map('console', 'dark', hl);
      expect(R.lineProblems(shipped, 'dark').filter((p) => !R.excused('console/dark', shipped, p)), hl).toEqual([]);
    }
  });
  it('a dark hairline fainter than Hoody\'s', () => {
    const t = tokenMap('x', 'dark', '', ':root[data-hx-look="x"][data-hx-theme="dark"] { --hx-line: rgb(255 255 255 / 8%); }');
    expect(R.lineProblems(t, 'dark')).toEqual(['line: --hx-line on --hx-bg: 1.2711:1 under 1.3220:1', 'line: --hx-line on --hx-card: 1.2825:1 under 1.3220:1']);
  });
  it('the logo on a see-through plate is laid over the navigation it sits on, and the charcoal sidebar is held too', () => {
    // A faint white plate on the dark sidebar: dark, so the light mark stands on it; laid on the navigation it is not
    // named, but the first judgement lays a ground alone on white, and there the plate is white: it is still named.
    expect(R.brandProblems(R.withDecls(map(DEFAULT, 'dark'), ['--nav-pick: rgb(255 255 255 / 14%)']))).toEqual([expect.stringMatching(/^brand: currentRow: /)]);
    const side = R.withDecls(clean, ['--nav-pick-ink: #404040', '--nav-pick: #3a3a3a']);
    const bad = R.lookProblems(clean, 'light', hoody, side).join('\n');
    expect(bad).toContain('brand: currentRow on sidebar (charcoal sidebar): #404040 on #3a3a3a is 1.10:1, under 3:1');
    expect(R.brandProblems(clean)).toEqual([]);
    // The lockup's ground is the sidebar itself: a see-through sidebar is laid on the page once (half white on black).
    const once = R.withDecls(hoody, ['--hx-bg: #000000', '--hx-sidebar: rgb(255 255 255 / 50%)', '--nav-ink: #404040']);
    expect(R.brandProblems(once).filter((p) => p.includes('sidebarLockup'))).toEqual(['brand: sidebarLockup: #404040 on #808080 is 2.61:1, under 3:1']);
    // The app installation mark is held on the card, as first judged, and on the card's body it is painted on.
    expect(R.BRAND_ALSO_ON).toEqual({ install: ['--card-body'] });
    expect(R.BRAND_NAV).toEqual({ sidebarLockup: ['sidebar'], currentRow: ['sidebar', 'computer'] });
    const body = R.brandProblems(R.withDecls(hoody, ['--card-body: var(--hx-ink)']));
    expect(body).toContainEqual(expect.stringMatching(/^brand: install on --card-body: #\w+ on #\w+ is 1\.00:1, under 3:1$/));
    expect(R.brandProblems(R.withDecls(hoody, ['--hx-card: #ffffff', '--card-body: #ffffff', '--hx-ink: #fafafa']))).toContainEqual(expect.stringMatching(/^brand: install: /));
  });
  it('every place is still judged as first judged, beside the painted reading, whatever that reading finds', () => {
    // The first judgement's own pairs, each named as it names them, for any place and wash.
    const t = R.withDecls(hoody, ['--hx-selected: rgb(0 0 0 / 90%)']);
    const first = R.brandProblems(t);
    expect(first).toContainEqual(expect.stringMatching(/^brand: agentsRailNow under --hx-selected: /));
    // The faint white plate a dark sidebar draws is named by the first judgement only (its ground alone on white).
    expect(R.brandLaidProblems(R.withDecls(map(DEFAULT, 'dark'), ['--nav-pick: rgb(255 255 255 / 14%)']))).toEqual([]);
  });
  it('a made theme keeps the full bold step; a shipped look the shipped one', () => {
    const t = x('--fw-bold: 610; --fw-medium: 500;');
    expect(R.lookProblems(t, 'light', hoody).join('\n')).not.toContain('weight:');
    expect(R.madeProblems(t, 'light', hoody)).toContain('weight: --fw-bold over --fw-medium: 110 under 150');
    expect(hoodyNamed(R.madeProblems(clean, 'light', hoody).filter((p) => !p.startsWith('weight:')))).toEqual([]);
  });
  it('a hex colour of five or seven digits is refused, never read as a colour that passes', () => {
    for (const d of ['--nav-live: #0000000;', '--hx-mark-needs-edge: #0000000;', '--nav-live: #00000;'])
      expect(() => R.madeProblems(x(d), 'light', hoody), d).toThrow(/not a plain colour/);
    // keeps: 3, 4, 6 and 8 digits read as the browser reads them.
    const m = new Map([['--a', '#fff'], ['--b', '#0f08'], ['--c', '#336699'], ['--d', '#33669980']]);
    expect(['--a', '--b', '--c', '--d'].map((n) => colour(m, n))).toEqual([[255, 255, 255, 1], [0, 255, 0, 0x88 / 255], [0x33, 0x66, 0x99, 1], [0x33, 0x66, 0x99, 0x80 / 255]]);
  });
  describe("the thumb's shadow line: every way a shadow is written is read, or named; never skipped, never a throw", () => {
    const shadow = (v: string) => R.markProblems(R.withDecls(hoody, ['--hx-tog-on-line: #848181', `--sh-tog: ${v}`])).filter((p) => p.includes('--sh-tog'));
    const LINE = 'segment: --hx-tog-on-line on --sh-tog: 1.00:1';
    it.each([
      ['zeros spelled with px', '0px 1px 0px #848181'],
      ['no blur', '0 1px #848181'],
      ['the colour first', '#848181 0 1px 0'],
      ['a spread', '0 1px 0 1px #848181'],
      ['a ring of spread alone', '0 0 0 1px #848181'],
      ['rem', '0 0.0625rem 0 #848181'],
      ['the crisp line as the first of two layers', '0 1px 0 #848181, 0 4px 10px #000000'],
      ['the crisp line as the second of two layers', '0 4px 10px #000000, 0 1px 0 #848181'],
    ])('a crisp line: %s', (_, v) => expect(shadow(v)).toEqual([LINE]));
    it.each([
      ['inset', 'inset 0 1px 0 #848181'],
      ['blurred', '0 1px 4px #848181'],
      ['none', 'none'],
      ['see-through', '0 0 #0000'],
    ])('no line to judge: %s', (_, v) => expect(shadow(v)).toEqual([]));
    it.each([
      ['no colour', '0 1px'],
      ['currentColor', '0 1px 0 currentColor'],
      ['a colour name the judge does not know', '0 1px 0 black'],
      ['a word', 'wobble'],
      ['a length after the colour', '0 #848181 1px'],
      ['five lengths', '0 1px 0 0 0 #848181'],
      ['a length with no unit', '0 1 0 #848181'],
      ['an unknown token', '0 1px 0 var(--nope)'],
      ['an empty layer after the last comma', '0 1px #0000,'],
      ['an empty layer before the first comma', ', 0 1px 0 #848181'],
      ['an empty layer between two commas', '0 1px 0 #848181,, 0 4px 10px #000000'],
      ['a colour of seven hex digits', '0 1px 0 #8481810'],
      ['a colour of five hex digits', '0 1px 0 #84818'],
    ])('unreadable, named: %s', (_, v) => expect(shadow(v)).toEqual(['segment: --sh-tog: not a shadow the judge can read']));
    it('lines that overlap are seen together; lines on opposite sides are not', () => {
      // Each 8% line alone leaves this edge at 3.34:1; where the two cover the same row the edge stands at 2.81:1.
      const edge = (v: string) => R.markProblems(R.withDecls(hoody, ['--hx-tog-on-line: #707070', `--sh-tog: ${v}`])).filter((p) => p.includes('--sh-tog'));
      expect(edge('0 1px 0 rgb(0 0 0 / 8%)')).toEqual([]);
      expect(edge('0 1px 0 rgb(0 0 0 / 8%), 0 2px 0 rgb(0 0 0 / 8%)')).toEqual(['segment: --hx-tog-on-line on --sh-tog: 2.81:1']);
      expect(edge('0 0 0 1px rgb(0 0 0 / 8%), 0 1px 0 rgb(0 0 0 / 8%)')).toEqual(['segment: --hx-tog-on-line on --sh-tog: 2.81:1']);
      expect(edge('0 1px 0 rgb(0 0 0 / 8%), 0 -1px 0 rgb(0 0 0 / 8%)')).toEqual([]);
      // Each line is still judged on its own, whatever the box: a far white line cannot hide a black one beside the edge.
      const swiss = (v: string) => R.markProblems(R.withDecls(map('swiss', 'light'), [`--sh-tog: ${v}`])).filter((p) => p.includes('--sh-tog'));
      expect(swiss('0 35px #fff, 0 1px #000')).toContain('segment: --hx-tog-on-line on --sh-tog: 1.00:1');
      // Each failing line is named once per line, as first judged, beside the painted reading.
      const lines = swiss('0 1px #000, 0 -1px #111');
      expect(lines.filter((p) => p.startsWith('segment: --hx-tog-on-line on --sh-tog: ')).length).toBeGreaterThanOrEqual(2);
      // A layer that draws nothing outside the box (no offset, no spread) leaves no line.
      expect(R.crispShadowSpots([{ inset: false, x: 0, y: 0, blur: 0, spread: 0, colour: [0, 0, 0, 1] }], [255, 255, 255, 1])).toEqual([]);
    });
    it('the shipped shadows all read', () => {
      for (const look of LOOK_NAMES) for (const mode of MODES) expect(R.shadowLayers(map(look, mode), '--sh-tog'), `${look} ${mode}`).not.toBeNull();
    });
  });
  it('the marks judge names an invisible navigation ring on its own', () => {
    expect(R.markProblems(x('--focus-ring-inset: inset 0 0 0 2px var(--hx-sidebar);')).join('\n')).toContain('nav-ring: ring on sidebar: 1.00:1');
  });
  it('the charcoal sidebar is held to the fixed marks too; a see-through navigation ground is laid over the page', () => {
    expect(R.lookProblems(clean, 'light', hoody, R.withDecls(clean, ['--hx-sidebar: #e4e4e4'])).join('\n')).toContain('fixed: --hx-r-red contrast on --hx-sidebar (charcoal sidebar)');
    expect(R.navGround(R.withDecls(hoody, ['--hx-sidebar: transparent']), 'sidebar')).toEqual(colour(hoody, '--hx-bg'));
    expect(R.navGround(R.withDecls(hoody, ['--bottom-nav-bg: transparent']), 'bottom')).toEqual(colour(hoody, '--hx-bg'));
  });
});
