// @vitest-environment node
// The picture behind the page (tokens.css --page-wallpaper, drawn by shell/AppShell.module.css .main).
//   - Only Studio draws one, only on the clear pages (Home, Computers, the first screen): a woven pattern in the page's own
//     tone. Every other look and page, Performance mode, forced colours, print and a person who saves data have none, so
//     nothing is loaded there.
//   - Every text colour that stands on the page itself keeps 4.5:1 over any spot of the pattern, judged against the
//     darkest (light) or brightest (dark) value each channel reaches anywhere in it, which no pixel goes past, without
//     the veil's help: the veil starts at nothing.
//   - How strong the pattern is stands in one place, the opacity of the drawing's outer group. The test reads it there,
//     so a new strength needs no change here unless a text colour fails.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import { HIGHLIGHTS, LOOK_NAMES, tokenMap } from '../app/conformance/lookTokens';
import { colour, over, ratio, type RGBA } from './theme/colour';

const SRC = join(import.meta.dirname, '..');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8');
const MODES = ['light', 'dark'] as const;

/** Each drawing: its hash at full strength, and the colour no pixel of it goes past then, over the page's ground (each
 *  channel's lowest value by day, its highest by night). A changed drawing is measured again. */
const PICTURES = {
  light: { file: 'day.svg', token: '--lining-day', sha256: '36263618ff2f34044d474b4efd63c91cf5b2ec954e1dd00a5da0edceee18b7de', extreme: [224, 224, 218, 1] },
  dark: { file: 'night.svg', token: '--lining-night', sha256: '5567552ab1c65451c2fc48bed0fa25ac8951d0d14d13e032b9581a70d9f6007f', extreme: [41, 43, 45, 1] },
} as const satisfies Record<'light' | 'dark', { file: string; token: string; sha256: string; extreme: RGBA }>;
/** Every colour the Hub writes text in on the page itself. */
const TEXT_ON_PAGE = ['--hx-ink', '--hx-heading', '--hx-dim', '--hx-muted', '--hx-faint', '--hx-link', '--hx-blue-text', '--hx-ok', '--hx-warn-text', '--hx-danger-text'];

const STRENGTH = /(viewBox="0 0 384 384"><g opacity=")([\d.]+)(">)/;
const drawing = (mode: 'light' | 'dark') => read(`kit/assets/lining/${PICTURES[mode].file}`);
const strengthOf = (svg: string) => Number(STRENGTH.exec(svg)?.[2]);

/** The text colours under 4.5:1 on the pattern's extreme colour at a strength. */
function unread(theme: ReadonlyMap<string, string>, extreme: RGBA, strength: number): string[] {
  const behind = over([extreme[0], extreme[1], extreme[2], strength], colour(theme, '--hx-bg'));
  return TEXT_ON_PAGE.flatMap((t) => {
    const r = ratio(over(colour(theme, t), behind), behind);
    return r < 4.5 ? [`${t}: ${r.toFixed(2)}:1`] : [];
  });
}

describe('the drawings', () => {
  it.each(MODES)('%s: the drawing is the one its extreme colour was read from, at any strength, and loads nothing', (mode) => {
    const svg = drawing(mode);
    expect(strengthOf(svg)).toBeGreaterThan(0);
    expect(strengthOf(svg)).toBeLessThanOrEqual(1);
    const full = svg.replace(STRENGTH, (_, before: string, _strength: string, after: string) => `${before}1${after}`);
    expect(createHash('sha256').update(full).digest('hex')).toBe(PICTURES[mode].sha256);
    expect(svg.replace('xmlns="http://www.w3.org/2000/svg"', '')).not.toMatch(/https?:|<image|<text|<style|<script|data:/);
    expect(tokenMap('hoody', mode).get(PICTURES[mode].token)).toBe(`url("./assets/lining/${PICTURES[mode].file}")`);
  });

  it('both are equally strong', () => {
    expect(strengthOf(drawing('dark'))).toBe(strengthOf(drawing('light')));
  });
});

describe('which looks draw one', () => {
  it('only Studio, light and dark, each with its own drawing, on the clear page alone', () => {
    for (const look of LOOK_NAMES)
      for (const mode of MODES) {
        const map = tokenMap(look, mode);
        expect(map.get('--page-wallpaper'), `${look} ${mode}`).toBe('none');
        expect(map.get('--page-plate'), `${look} ${mode}`).toBe('transparent');
        const clear = map.get('--page-wallpaper-clear')!;
        if (look !== 'studio') expect(clear, `${look} ${mode}`).toBe('none');
        else expect(clear.match(/var\(--lining-(?:day|night)\)/g), mode).toEqual([`var(${PICTURES[mode].token})`]);
      }
  });

  it.each(MODES)("studio %s: a veil of the page's own ground that starts at nothing and only thickens, then the tile; both scroll with the page", (mode) => {
    const map = tokenMap('studio', mode);
    const value = map.get('--page-wallpaper-clear')!.replace(/\s+/g, ' ').trim();
    const [r, g, b] = colour(map, '--hx-bg');
    const stops = [...value.matchAll(/rgb\((\d+ \d+ \d+) \/ (\d+)%\) clamp\((\d+)px, [^,]+, (\d+)px\)/g)];
    expect(stops.map((s) => s[1])).toEqual(Array(5).fill(`${r} ${g} ${b}`));
    expect(stops.map((s) => Number(s[2]))).toEqual([0, 24, 56, 78, 86]);
    expect(stops.map((s) => Number(s[3]))).toEqual([120, 340, 620, 880, 1120]);
    expect(stops.map((s) => Number(s[4]))).toEqual([150, 420, 780, 1160, 1480]);
    expect(value.startsWith('linear-gradient(to bottom, ')).toBe(true);
    expect(value.endsWith(`) 0 0 / 100% 100% no-repeat local, var(${PICTURES[mode].token}) 50% 0 / 384px 384px repeat local`)).toBe(true);
  });

  it('Performance mode draws none, in every look', () => {
    for (const [file, selector] of [['kit/tokens.css', ':root[data-hx-perf="on"]'], ['kit/looks.after.css', ':root[data-hx-look][data-hx-perf="on"]']] as const) {
      const set: string[] = [];
      postcss.parse(read(file)).walkRules(selector, (r) => r.walkDecls(/^--page-wallpaper/, (d) => void set.push(`${d.prop}: ${d.value}`)));
      expect(set, file).toEqual(['--page-wallpaper: none', '--page-wallpaper-clear: none']);
    }
  });
});

describe('the shell draws it', () => {
  /** Every background the shell's stylesheet gives the content area, with its selector and the at-rule it sits in, in order. */
  const drawn: string[] = [];
  postcss.parse(read('shell/AppShell.module.css')).walkDecls(/^background/, (d) => {
    const rule = d.parent as postcss.Rule;
    if (!/\.(?:main|clear|plain)\b/.test(rule.selector)) return;
    const at = rule.parent?.type === 'atrule' ? `@${(rule.parent as postcss.AtRule).name} ${(rule.parent as postcss.AtRule).params} ` : '';
    drawn.push(`${at}${rule.selector} ${d.prop}: ${d.value}`);
  });

  it('behind the content area; the clear one where the page asks; none when data is saved, in forced colours or on paper', () => {
    expect(drawn).toEqual([
      '.main background: var(--page-wallpaper)',
      '.clear background: var(--page-wallpaper-clear)',
      '.plain background: none',
      '@media (forced-colors: active), (prefers-reduced-data: reduce), print .main background: none',
    ]);
    expect(read('shell/regions.tsx')).toContain('saveData() && s.plain');
  });

  it('only Home, Computers and the first screen (onboarding) ask for the clear one', () => {
    const asks = readdirSync(join(SRC, 'pages'), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .filter((name) => {
        try {
          return /^\s*wallpaper:/m.test(read(`pages/${name}/page.ts`));
        } catch {
          return false;
        }
      });
    expect(asks.sort()).toEqual(['computers', 'home', 'onboarding']);
  });

  it('Home puts its messages off a card on the plate', () => {
    const plated: string[] = [];
    postcss.parse(read('pages/home/parts/parts.module.css')).walkDecls('background', (d) => {
      if (d.value === 'var(--page-plate)') plated.push((d.parent as postcss.Rule).selector);
    });
    expect(plated).toEqual(['.canvas']);
  });
});

describe('text on the page reads over any spot of the pattern', () => {
  it.each(MODES)('studio %s: every text colour, under every highlight, with no veil at all', (mode) => {
    for (const hl of ['', ...HIGHLIGHTS]) expect(unread(tokenMap('studio', mode, hl), PICTURES[mode].extreme, strengthOf(drawing(mode))), hl).toEqual([]);
  });

  it('a pattern that is too strong is caught', () => {
    expect(unread(tokenMap('studio', 'light'), [150, 150, 146, 1], 1)).not.toEqual([]);
    expect(unread(tokenMap('studio', 'dark'), [120, 122, 124, 1], 1)).not.toEqual([]);
  });
});
