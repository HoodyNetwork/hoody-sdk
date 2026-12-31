// @vitest-environment node
// The frame geometry module (frame.ts) against what draws the frame: tokens.css, the JS copies in AppShell.tsx and
// ListDetailPage.tsx (until they import it), the list-detail stylesheet's breakpoint literal, and the look split of
// kit/theme/geometry.ts (a frame token is layout-owned: a look made from seeds may not set it). Then the precedence
// (drag > theme > FULL), the ranges and steps, and the derived widths, against the shell's own formulas.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TOKENS_CSS } from '../../app/conformance/lookTokens';
import { KEPT_GEOMETRY, seedMaySet } from '../theme/geometry';
import {
  dockMax,
  FRAME_FIXED,
  FRAME_TOKENS,
  type FrameToken,
  frameCss,
  FULL_FRAME,
  fitToken,
  LIST_DETAIL,
  resolveFrame,
  sidebarDrawn,
  sidebarRange,
  STACK_MAX_PX,
  topbarFor,
} from './frame';

const SRC = join(import.meta.dirname, '..', '..');
const read = (f: string) => readFileSync(join(SRC, f), 'utf8');
/** The shell's sources that may hold the copies: AppShell.tsx, and the shell controller and grid once the shell is
 *  split into them (each read only when it exists). */
const APPSHELL = ['shell/AppShell.tsx', 'shell/controller.ts', 'shell/grid/shellGrid.ts']
  .filter((f) => existsSync(join(SRC, f)))
  .map(read)
  .join('\n');
const LDP = read('kit/layouts/ListDetailPage.tsx');
const LDP_CSS = read('kit/layouts/ListDetailPage.module.css');
/** The first `:root` value of a tokens.css length token, in px. */
const tokenPx = (name: string): number => {
  const m = TOKENS_CSS.match(new RegExp(`(?:^|[;{\\s])${name}\\s*:\\s*(\\d+(?:\\.\\d+)?)px\\s*;`));
  if (!m) throw new Error(`${name} is not a px token in tokens.css`);
  return Number(m[1]);
};
/** `const NAME = 123;` in a source file (a JS copy that does not import this module yet), or undefined when gone. */
const constIn = (src: string, name: string): number | undefined => {
  const m = src.match(new RegExp(`(?:^|\\n)(?:export )?const ${name}\\s*=\\s*(\\d+)\\s*;`));
  return m ? Number(m[1]) : undefined;
};
const imports = (src: string) => /from '@kit\/geometry\/frame'|from '\.\.\/geometry\/frame'|from '\.\/geometry\/frame'/.test(src);

describe('frame geometry: one source', () => {
  it('every frame token default is the tokens.css value', () => {
    for (const k of Object.keys(FRAME_TOKENS) as FrameToken[]) expect(tokenPx(`--${k}`), k).toBe(FRAME_TOKENS[k].def);
  });
  it('the phone top bar height is the tokens.css phone rule, below 600', () => {
    const m = TOKENS_CSS.match(/@media \(width < (\d+)px\)\s*\{\s*:root\s*\{[^}]*?--topbar-h:\s*var\(--topbar-phone\)/);
    expect(m, 'the phone media rule that sets --topbar-h').not.toBeNull();
    expect(Number(m![1])).toBe(FRAME_FIXED.phoneBelow);
    expect(tokenPx('--topbar-phone')).toBe(FRAME_FIXED.phoneTopbarH);
  });
  it('the frame tokens are layout-owned: KEPT in the look split, so a seed look never sets one', () => {
    for (const k of Object.keys(FRAME_TOKENS)) {
      expect(KEPT_GEOMETRY, k).toContain(`--${k}`);
      expect(seedMaySet(`--${k}`), k).toBe(false);
    }
  });
  it("AppShell's copies equal the module (or AppShell imports it)", () => {
    if (imports(APPSHELL)) return;
    const s = APPSHELL.match(/const SIDEBAR\s*=\s*\{\s*min:\s*(\d+),\s*max:\s*(\d+),\s*def:\s*(\d+)\s*\}/);
    expect(s, 'SIDEBAR in AppShell.tsx').not.toBeNull();
    expect(s!.slice(1).map(Number)).toEqual([FRAME_TOKENS['sidebar-w'].min, FRAME_TOKENS['sidebar-w'].max, FRAME_TOKENS['sidebar-w'].def]);
    expect(constIn(APPSHELL, 'RAIL_W')).toBe(FRAME_TOKENS['sidebar-w-collapsed'].def);
    expect(constIn(APPSHELL, 'RAIL_SNAP')).toBe(FRAME_FIXED.railSnap);
    expect(constIn(APPSHELL, 'SIDEBAR_PAGE_MIN')).toBe(FRAME_FIXED.sidebarPageMin);
    expect(constIn(APPSHELL, 'OVERLAY_PAGE_MIN')).toBe(FRAME_FIXED.overlayPageMin);
    expect(APPSHELL).toMatch(new RegExp(`ask\\.width \\?\\? \\(xl \\? ${FRAME_FIXED.dockDefault.wide} : wide \\? ${FRAME_FIXED.dockDefault.desktop} : ${FRAME_FIXED.dockDefault.tablet}\\)`));
    // The tier edges: as literal media queries, or as an edge table the queries are built from (the shell's own, or
    // the theme reader's EDGES that the shell grid reads).
    const edgeSrc = APPSHELL + (existsSync(join(SRC, 'kit/theme/v3/catalogue.ts')) ? read('kit/theme/v3/catalogue.ts') : '');
    for (const [q, name, w] of [['width >= ', 'desktop', FRAME_FIXED.edges.desktop], ['width < ', 'tablet', FRAME_FIXED.edges.tablet], ['width >= ', 'wide', FRAME_FIXED.edges.wide]] as const)
      expect(edgeSrc.includes(`'(${q}${w}px)'`) || new RegExp(`\\b${name}:\\s*(?:\\{\\s*def:\\s*)?${w}\\b`).test(edgeSrc), `the ${name} edge ${w}`).toBe(true);
  });
  it("the theme reader's token ranges equal the module (or it imports them), once the reader exists", () => {
    const f = 'kit/theme/v3/catalogue.ts';
    if (!existsSync(join(SRC, f))) return;
    const src = read(f);
    if (imports(src) || /from '\.\.\/\.\.\/geometry\/frame'/.test(src)) return;
    for (const [k, r] of Object.entries(FRAME_TOKENS)) {
      const m = src.match(new RegExp(`'${k}':\\s*\\{\\s*def:\\s*(\\d+),\\s*min:\\s*(\\d+),\\s*max:\\s*(\\d+),\\s*step:\\s*(\\d+)\\s*\\}`));
      expect(m, `${k} in ${f}`).not.toBeNull();
      expect(m!.slice(1).map(Number), k).toEqual([r.def, r.min, r.max, r.step]);
    }
  });
  it("ListDetailPage's copies equal the module (or it imports it)", () => {
    if (imports(LDP)) return;
    expect(constIn(LDP, 'LIST_MIN')).toBe(LIST_DETAIL.listMin);
    expect(constIn(LDP, 'LIST_MAX')).toBe(LIST_DETAIL.listMax);
    expect(constIn(LDP, 'SEP')).toBe(LIST_DETAIL.sep);
    expect(constIn(LDP, 'DETAIL_MIN')).toBe(LIST_DETAIL.detailMin);
    expect(constIn(LDP, 'XS_PX')).toBe(LIST_DETAIL.xs);
    expect(constIn(LDP, 'STACK_MAX_PX')).toBe(STACK_MAX_PX);
  });
  it('the list-detail CSS agrees: its tokens and the one-pane breakpoint literal (derived, not themeable)', () => {
    expect(STACK_MAX_PX).toBe(LIST_DETAIL.listMin + LIST_DETAIL.sep + LIST_DETAIL.detailMin - 1);
    expect(STACK_MAX_PX).toBe(845);
    expect(tokenPx('--pane-list-min')).toBe(LIST_DETAIL.listMin);
    expect(tokenPx('--detail-min')).toBe(LIST_DETAIL.detailMin);
    expect(LDP_CSS).toMatch(new RegExp(`--ld-sep:\\s*${LIST_DETAIL.sep}px;`));
    expect(LDP_CSS, 'the ldpage container query is STACK_MAX_PX + 1').toContain(`@container ldpage (width < ${STACK_MAX_PX + 1}px)`);
    expect(LDP_CSS.match(/@container ldpage \(width < (\d+)px\)/g)?.every((q) => q.includes(`${STACK_MAX_PX + 1}px`))).toBe(true);
  });
});

describe('frame geometry: ranges and precedence', () => {
  it('FULL is the tokens.css frame', () => {
    expect(FULL_FRAME).toEqual(Object.fromEntries(Object.entries(FRAME_TOKENS).map(([k, r]) => [k, r.def])));
    expect(resolveFrame()).toEqual(FULL_FRAME);
    expect(resolveFrame(null, null)).toEqual(FULL_FRAME);
    expect(FULL_FRAME['sidebar-w']).toBe(240);
  });
  it('a theme value is fitted into its range, on its step; a non-number is FULL', () => {
    expect(fitToken('sidebar-w', 300)).toBe(300);
    expect(fitToken('sidebar-w', 302)).toBe(304);
    expect(fitToken('sidebar-w', 999)).toBe(360);
    expect(fitToken('sidebar-w', 10)).toBe(200);
    expect(fitToken('content-max', 1234)).toBe(1240);
    for (const bad of [Number.NaN, Infinity, '300', null, undefined, {}]) expect(fitToken('topbar-h', bad)).toBe(56);
    for (const k of Object.keys(FRAME_TOKENS) as FrameToken[]) {
      const r = FRAME_TOKENS[k];
      expect((r.def - r.min) % r.step, `${k} def on its step`).toBe(0);
      expect((r.max - r.min) % r.step, `${k} max on its step`).toBe(0);
      expect(r.min <= r.def && r.def <= r.max, k).toBe(true);
    }
  });
  it("the theme's tokens beat FULL; unknown keys and look tokens are ignored", () => {
    const f = resolveFrame({ 'sidebar-w': 280, 'topbar-h': 64, '--bw': 3, colour: 'red', 'rail-w': 300 });
    expect(f['sidebar-w']).toBe(280);
    expect(f['topbar-h']).toBe(64);
    expect(f['rail-w']).toBe(300);
    expect(Object.keys(f).sort()).toEqual(Object.keys(FRAME_TOKENS).sort());
  });
  it('every built-in look draws its frame tokens inside their ranges, so none is ever clamped', () => {
    // A look's stylesheet (kit/themes/<name>.css, read whole: every rule, light, dark and each media block) may set a
    // frame token as a px length (studio's top bar is 76). Each value must sit inside FRAME_TOKENS' range for it, so a
    // theme document carrying a look's own value is drawn as written. looks.after.css (the phone copies, 48 px) too.
    const dir = join(SRC, 'kit', 'themes');
    const sheets: (readonly [string, string])[] = readdirSync(dir).filter((f) => f.endsWith('.css')).map((f) => [`kit/themes/${f}`, read(`kit/themes/${f}`)] as const);
    expect(sheets.length, 'kit/themes holds the looks').toBeGreaterThanOrEqual(6);
    sheets.push(['kit/looks.after.css', read('kit/looks.after.css')]);
    const seen: string[] = [];
    for (const [file, css] of sheets) {
      for (const k of Object.keys(FRAME_TOKENS) as FrameToken[]) {
        const { min, max } = FRAME_TOKENS[k];
        for (const m of css.matchAll(new RegExp(`(?:^|[;{\\s])--${k}\\s*:\\s*([^;}]+)`, 'g'))) {
          const raw = m[1]!.trim();
          if (file === 'kit/looks.after.css' && raw === 'var(--topbar-phone)') continue; // each look's own phone height
          const px = /^(\d+(?:\.\d+)?)px$/.exec(raw);
          // A look that sets a frame token sets a plain length: anything else (calc, var) could leave the range.
          expect(px, `${file} --${k}: ${raw} is a px length`).not.toBeNull();
          const v = Number(px![1]);
          expect(v >= min && v <= max, `${file} --${k}: ${v}px inside ${min}-${max}`).toBe(true);
          seen.push(`${file} --${k} ${v}`);
        }
      }
    }
    // The check reads real values (not a vacuous pass): studio's 60 px top bar is among them.
    expect(seen).toContain('kit/themes/studio.css --topbar-h 60');
  });
  it('a theme top bar of 80 is drawn as written above 600, and the phone keeps its 48 below', () => {
    expect(fitToken('topbar-h', 80)).toBe(80);
    expect(fitToken('topbar-h', 84)).toBe(80);
    const f = resolveFrame({ 'topbar-h': 80 });
    expect(topbarFor(f, 390)).toBe(48);
    expect(topbarFor(f, 1440)).toBe(80);
    expect(frameCss(f, 390)).toEqual({});
    expect(frameCss(f, 1024)).toEqual({ '--topbar-h': '80px' });
  });
  it("the person's dragged width beats the theme's sidebar width, within the drag range", () => {
    expect(resolveFrame({ 'sidebar-w': 300 }, { sidebarW: 220 })['sidebar-w']).toBe(220);
    expect(resolveFrame({ 'sidebar-w': 300 }, {})['sidebar-w']).toBe(300);
    expect(resolveFrame(null, { sidebarW: 999 })['sidebar-w']).toBe(360);
    expect(resolveFrame(null, { sidebarW: Number.NaN })['sidebar-w']).toBe(240);
    // The drag range keeps FULL's limits; its default is the theme's width (a reset draws the theme, not FULL).
    expect(sidebarRange(resolveFrame({ 'sidebar-w': 300 }))).toEqual({ min: 200, max: 360, def: 300 });
    expect(sidebarRange()).toEqual({ min: 200, max: 360, def: 240 });
  });
});

describe("frame geometry: derived widths equal the shell's formulas", () => {
  // AppShell: sidebarDrawn = vw > 0 ? min(w, max(SIDEBAR.min, vw - SIDEBAR_PAGE_MIN)) : w
  const shellDrawn = (w: number, vw: number) => (vw > 0 ? Math.min(w, Math.max(200, vw - 480)) : w);
  // AppShell: dockMax = overlay && vw > 0 ? min(DOCK_MAX, vw - side - OVERLAY_PAGE_MIN) : DOCK_MAX
  const shellDockMax = (mode: string, vw: number, side: number) => (mode === 'overlay' && vw > 0 ? Math.min(560, vw - side - 288) : 560);
  it('the drawn sidebar width', () => {
    for (const vw of [0, 600, 680, 768, 1024, 1279, 1440, 2560]) for (const w of [200, 240, 300, 360]) expect(sidebarDrawn(w, vw), `${w} at ${vw}`).toBe(shellDrawn(w, vw));
    expect(sidebarDrawn(360, 768)).toBe(288);
    expect(sidebarDrawn(360, 600)).toBe(200);
  });
  it('the dock limit', () => {
    for (const mode of ['push', 'overlay', 'sheet'] as const) for (const vw of [0, 768, 1024, 1279]) for (const side of [56, 240]) expect(dockMax(mode, vw, side, 560)).toBe(shellDockMax(mode, vw, side));
  });
  it('the top bar: the theme above 600, the fixed phone height below', () => {
    const f = resolveFrame({ 'topbar-h': 64 });
    expect(topbarFor(f, 599)).toBe(48);
    expect(topbarFor(f, 600)).toBe(64);
    expect(topbarFor(FULL_FRAME, 1440)).toBe(56);
  });
  it('frameCss writes only what differs from FULL, never the dragged width, never the top bar below 600', () => {
    expect(frameCss(FULL_FRAME, 1440)).toEqual({});
    const f = resolveFrame({ 'sidebar-w': 300, 'topbar-h': 64, 'content-max': 1800 });
    expect(frameCss(f, 1440)).toEqual({ '--topbar-h': '64px', '--content-max': '1800px' });
    expect(frameCss(f, 390)).toEqual({ '--content-max': '1800px' });
  });
});
