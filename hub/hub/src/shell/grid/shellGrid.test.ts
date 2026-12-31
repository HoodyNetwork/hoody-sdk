// FULL's shell, read by the v3 reader (kit/theme/v3) and drawn by the renderer the shell uses (shellGrid), against
// the grid CSS it replaced. The oracle (oracle.json) was read from the untouched Hub in Chromium:
// computed grid-template-areas/columns/rows of the shell for 4 widths x 10
// states. Each track is resolved to px with that row's own variables (auto tracks take the oracle's px: their height is
// content), and must equal the computed value.
import { describe, expect, it } from 'vitest';
import oracle from './oracle.json';
import { fullDocument, fullShell, PHONE_QUERY, shellGrid, shellOf, tierOfMedia, tierOfWidth, WIDE_QUERY, XL_QUERY } from './shellGrid';

interface Row {
  width: number;
  state: string;
  error?: string;
  classes: string[];
  areas: string;
  cols: string;
  rows: string;
  vars: { sidebarW: string; railW: string; topbarH: string; dockCur: string };
}

const HEIGHT = 900;
const px = (s: string) => Number.parseFloat(s);

/** The px of each track. The side bar and the top bar name the size they have where no look sets one; where one does, it counts. */
function resolve(tracks: string[], measured: number[], total: number, v: Row['vars']): number[] {
  const fixed = tracks.map((t, i) => {
    if (t === 'minmax(0, 1fr)') return null;
    if (t === '0') return 0;
    if (t === 'auto') return measured[i] ?? 0;
    if (t === 'var(--sidebar-w, 242px)') return px(v.sidebarW);
    if (t === 'var(--sidebar-w-collapsed)') return px(v.railW);
    if (t === 'var(--topbar-h, 60px)') return px(v.topbarH);
    if (t === 'var(--dock-cur)') return px(v.dockCur);
    throw new Error(`unknown track ${t}`);
  });
  const rest = total - fixed.reduce<number>((a, b) => a + (b ?? 0), 0);
  const frs = fixed.filter((x) => x === null).length;
  return fixed.map((x) => (x === null ? rest / frs : x));
}

const rows = (oracle as Row[]).filter((r) => !r.error);

describe('FULL_SHELL reproduces today\'s shell grid', () => {
  it('the shell drawn without the reader is exactly what the reader gives for FULL\'s document', () => {
    expect(fullShell()).toEqual(shellOf(fullDocument()));
  });
  it('has oracle rows for every width', () => {
    expect(new Set(rows.map((r) => r.width))).toEqual(new Set([390, 1024, 1440, 2560]));
  });
  for (const r of rows) {
    it(`${r.width} ${r.state}`, () => {
      const out = shellGrid(fullShell(), tierOfWidth(r.width), {
        rail: r.classes.some((c) => /__rail_/.test(c)),
        focus: r.state.startsWith('focus'),
        pinned: r.state === 'focusPinned',
        askOpen: r.state.includes('askOpen'),
      });
      expect(out.areas.replace(/\s+/g, ' ')).toBe(r.areas.replace(/\s+/g, ' '));
      const mc = r.cols.split(' ').map(px);
      const mr = r.rows.split(' ').map(px);
      expect(out.cols.length, 'column count').toBe(mc.length);
      expect(out.rows.length, 'row count').toBe(mr.length);
      resolve(out.cols, mc, r.width, r.vars).forEach((v, i) => expect(v, `col ${i}`).toBeCloseTo(mc[i]!, 0));
      resolve(out.rows, mr, HEIGHT, r.vars).forEach((v, i) => expect(v, `row ${i}`).toBeCloseTo(mr[i]!, 0));
    });
  }
});

const S = (o: Partial<{ rail: boolean; focus: boolean; pinned: boolean; askOpen: boolean }> = {}) => ({ rail: false, focus: false, pinned: false, askOpen: false, ...o });

describe('the renderer: tiers, precedence and the parts outside the grid', () => {
  it('the tier edges are FULL\'s and the controller\'s media queries are built from them', () => {
    expect([PHONE_QUERY, WIDE_QUERY, XL_QUERY]).toEqual(['(width < 768px)', '(width >= 1280px)', '(width >= 1560px)']);
    expect([767, 768, 1279, 1280, 1559, 1560].map(tierOfWidth)).toEqual(['phone', 'tablet', 'tablet', 'desktop', 'desktop', 'wide']);
    expect(tierOfMedia({ phone: true, wide: false, xl: false })).toBe('phone');
    expect(tierOfMedia({ phone: false, wide: true, xl: true })).toBe('wide');
  });
  it('rail changes only the sidebar track, and only inline (the phone drawer ignores it)', () => {
    const on = shellGrid(fullShell(), 'desktop', S({ rail: true }));
    const off = shellGrid(fullShell(), 'desktop', S());
    expect(on.areas).toBe(off.areas);
    expect(on.cols).toEqual(['var(--sidebar-w-collapsed)', 'minmax(0, 1fr)', '0']);
    expect(off.cols).toEqual(['var(--sidebar-w, 242px)', 'minmax(0, 1fr)', '0']);
    expect(shellGrid(fullShell(), 'phone', S({ rail: true }))).toEqual(shellGrid(fullShell(), 'phone', S()));
  });
  it('the dock track is var(--dock-cur) only open + push + no focus', () => {
    expect(shellGrid(fullShell(), 'desktop', S({ askOpen: true })).cols[2]).toBe('var(--dock-cur)');
    expect(shellGrid(fullShell(), 'wide', S({ askOpen: true })).cols[2]).toBe('var(--dock-cur)');
    expect(shellGrid(fullShell(), 'tablet', S({ askOpen: true })).cols[2]).toBe('0');
    expect(shellGrid(fullShell(), 'desktop', S({ askOpen: true, focus: true })).cols).toEqual(['minmax(0, 1fr)']);
  });
  it('focus beats every tier, rail and dock; focusPinned beats focus', () => {
    for (const tier of ['phone', 'tablet', 'desktop', 'wide'] as const) {
      const f = shellGrid(fullShell(), tier, S({ focus: true, rail: true, askOpen: true }));
      expect([f.areas, f.cols, f.rows]).toEqual(['"main"', ['minmax(0, 1fr)'], ['minmax(0, 1fr)']]);
      const p = shellGrid(fullShell(), tier, S({ focus: true, pinned: true, rail: true, askOpen: true }));
      expect([p.areas, p.cols, p.rows]).toEqual(['"notice" "main"', ['minmax(0, 1fr)'], ['auto', 'minmax(0, 1fr)']]);
    }
    // pinned alone (no focus) changes nothing
    expect(shellGrid(fullShell(), 'desktop', S({ pinned: true }))).toEqual(shellGrid(fullShell(), 'desktop', S()));
  });
  it('outside the grid: the phone drawer, the sheet and overlay docks, the tab bar (hidden while Ask is open or in focus)', () => {
    expect(shellGrid(fullShell(), 'phone', S()).outside).toEqual({ side: 'drawer', dock: null, tabbar: true });
    expect(shellGrid(fullShell(), 'phone', S({ askOpen: true })).outside).toEqual({ side: 'drawer', dock: 'sheet', tabbar: false });
    expect(shellGrid(fullShell(), 'phone', S({ focus: true })).outside).toEqual({ side: 'drawer', dock: null, tabbar: false });
    expect(shellGrid(fullShell(), 'tablet', S({ askOpen: true })).outside).toEqual({ side: null, dock: 'overlay', tabbar: false });
    expect(shellGrid(fullShell(), 'desktop', S({ askOpen: true })).outside).toEqual({ side: null, dock: null, tabbar: false });
  });
  it('FULL goes through the v3 reader once and its tiers say what the controller reads', () => {
    expect(fullShell()).toBe(fullShell());
    const t = (id: 'phone' | 'tablet' | 'desktop' | 'wide') => shellGrid(fullShell(), id, S()).def;
    expect([t('phone').ask, t('tablet').ask, t('desktop').ask, t('wide').ask]).toEqual(['sheet', 'overlay', 'push', 'push']);
    expect([t('phone').railDefault, t('tablet').railDefault, t('desktop').railDefault]).toEqual(['default', 'collapsed', 'expanded']);
  });
});
