// The shell frame (frame.ts, over the kit's kit/geometry/frame.ts): one source for the JS lengths, equal to tokens.css;
// the theme's layout tokens are read, fitted and put on the document root beyond FULL's; look seeds still never set a
// frame length.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { seedMaySet } from '@kit/theme/geometry';
import { TOKENS } from '@kit/theme/v3/catalogue';
import { FULL_TOKENS } from '@kit/theme/v3/documents';
import { FRAME_FIXED, FRAME_TOKENS as KIT_TOKENS } from '@kit/geometry/frame';
import { FRAME_TOKENS, frameOf, FULL_FRAME, PHONE_TOPBAR_BELOW, RAIL_W, rootFrameProps, SIDEBAR, sidebarRange } from './frame';

const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const TOKENS_CSS = strip(readFileSync(join(import.meta.dirname, '..', 'kit', 'tokens.css'), 'utf8'));
const read = (f: string) => strip(readFileSync(join(import.meta.dirname, f), 'utf8'));
/** The first :root declaration of a token in tokens.css (the light ground's block, before any media or theme). */
const rootPx = (name: string): number | null => {
  const m = new RegExp(`(?:^|[;{\\s])${name}:\\s*(\\d+)px;`).exec(TOKENS_CSS);
  return m ? Number(m[1]) : null;
};

describe('one source for the frame lengths', () => {
  it('every frame token takes its FULL value from tokens.css (the catalogue, FULL_TOKENS and FULL_FRAME agree)', () => {
    for (const n of FRAME_TOKENS) {
      expect(rootPx(`--${n}`), n).toBe(TOKENS[n].def);
      expect(FULL_FRAME[n], n).toBe(TOKENS[n].def);
      expect((FULL_TOKENS as Record<string, unknown>)[n], n).toBe(TOKENS[n].def);
    }
  });
  it('the sidebar range and the rail width are the catalogue ranges (200 to 360, 240; 56); the fixed numbers the kit\'s', () => {
    expect(SIDEBAR).toEqual({ min: 200, max: 360, def: 240 });
    expect(RAIL_W).toBe(56);
    expect(SIDEBAR.min).toBeGreaterThan(FRAME_FIXED.railSnap);
    expect([FRAME_FIXED.railSnap, FRAME_FIXED.sidebarPageMin, FRAME_FIXED.overlayPageMin]).toEqual([128, 480, 288]);
    // The theme reader's catalogue and the kit's frame module hold the same ranges.
    for (const n of FRAME_TOKENS) {
      const k = KIT_TOKENS[n];
      expect([TOKENS[n].def, TOKENS[n].min, TOKENS[n].max], n).toEqual([k.def, k.min, k.max]);
    }
  });
  it('the phone top bar: tokens.css keeps 48 px below PHONE_TOPBAR_BELOW', () => {
    const block = new RegExp(`@media \\(width < ${PHONE_TOPBAR_BELOW}px\\)\\s*\\{\\s*:root\\s*\\{([^}]*)\\}`).exec(TOKENS_CSS)?.[1] ?? '';
    expect(block).toMatch(/--topbar-h:\s*var\(--topbar-phone\);/);
    expect(rootPx('--topbar-phone')).toBe(48);
    expect(FRAME_FIXED.phoneTopbarH).toBe(48);
  });
  it('the shell files hold no copy of the numbers: the controller reads the kit\'s frame module and frame.ts', () => {
    for (const f of ['controller.ts', 'regions.tsx', 'AppShell.tsx', 'frame.ts']) {
      // A time (DRAWER_OUT_MS = 400) is no length of the frame.
      const src = read(f).replace(/\b[A-Z_]+_MS = \d+;/g, '');
      expect(src, f).not.toMatch(/\b(?:OVERLAY_PAGE_MIN|RAIL_W|RAIL_SNAP|SIDEBAR_PAGE_MIN|SIDEBAR)\s*=\s*[\d{]/);
      expect(src, f).not.toMatch(/\b(?:288|480|128|360|400)\b/);
    }
    expect(read('controller.ts')).toMatch(/from '\.\/frame'/);
    expect(read('controller.ts')).toMatch(/from '@kit\/geometry\/frame'/);
    expect(read('frame.ts')).toMatch(/from '@kit\/geometry\/frame'/);
  });
});

describe('only a theme\'s layout tokens set the frame', () => {
  it('look seeds may set none of the frame tokens (kit/theme/geometry.ts keeps them)', () => {
    for (const n of FRAME_TOKENS) expect(seedMaySet(`--${n}`), n).toBe(false);
  });
});

describe('frameOf', () => {
  it('no tokens, "default" or FULL\'s values: FULL_FRAME itself', () => {
    expect(frameOf(undefined)).toBe(FULL_FRAME);
    expect(frameOf('default')).toBe(FULL_FRAME);
    expect(frameOf(null)).toBe(FULL_FRAME);
    expect(frameOf([])).toBe(FULL_FRAME);
    expect(frameOf({ ...(FULL_TOKENS as Record<string, number>) })).toBe(FULL_FRAME);
  });
  it('each token clamped to its range; a missing or non-number one is FULL\'s; unknown names are left out', () => {
    const f = frameOf({ 'sidebar-w': 999, 'topbar-h': 10, 'rail-w': 'wide', 'content-max': Number.NaN, 'sidebar-w-collapsed': 64, other: 5 });
    expect(f['sidebar-w']).toBe(360);
    expect(f['topbar-h']).toBe(44);
    expect(f['rail-w']).toBe(280);
    expect(f['content-max']).toBe(1600);
    expect(f['sidebar-w-collapsed']).toBe(64);
    expect(f['content-max-centered']).toBe(1440);
    expect(Object.keys(f).sort()).toEqual([...FRAME_TOKENS].sort());
    expect(Object.isFrozen(f)).toBe(true);
  });
});

describe('sidebarRange and rootFrameProps', () => {
  it('the theme\'s sidebar width is the default; the range stays the catalogue\'s', () => {
    expect(sidebarRange(FULL_FRAME)).toBe(SIDEBAR);
    expect(sidebarRange(frameOf({ 'sidebar-w': 300 }))).toEqual({ min: 200, max: 360, def: 300 });
    expect(sidebarRange(frameOf({ 'topbar-h': 64 }))).toBe(SIDEBAR);
  });
  it('FULL sets nothing on the root; a theme sets what differs, never the sidebar width', () => {
    expect(rootFrameProps(FULL_FRAME, 1440)).toEqual({});
    const f = frameOf({ 'sidebar-w': 300, 'sidebar-w-collapsed': 64, 'topbar-h': 64, 'content-max': 1200 });
    expect(rootFrameProps(f, 1440)).toEqual({ '--sidebar-w-collapsed': '64px', '--topbar-h': '64px', '--content-max': '1200px' });
  });
  it('the top bar height only from PHONE_TOPBAR_BELOW up (the phone keeps tokens.css\'s 48 px)', () => {
    const f = frameOf({ 'topbar-h': 64 });
    expect(rootFrameProps(f, PHONE_TOPBAR_BELOW - 1)).toEqual({});
    expect(rootFrameProps(f, PHONE_TOPBAR_BELOW)).toEqual({ '--topbar-h': '64px' });
  });
});
