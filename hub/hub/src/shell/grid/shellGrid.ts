// The ShellGrid renderer. A normalized v3 shell (kit/theme/v3: read, normalize,
// resolve) plus the shell controller's state in; the shell grid's CSS (areas, columns, rows) and the parts drawn
// outside the grid out. The tier and the state patches come from the reader's own `resolve` + `shellFor` (one precedence, one
// place); this file only turns tracks into CSS and says which parts are fixed overlays.
// A region id IS its CSS grid-area name: notice, side, top, line, main, dock (each region's `grid-area` in
// AppShell.module.css).
// Fixed precedence, highest first; a document cannot reorder it:
//   1. focusPinned beats focus; 2. focus beats every tier, rail and dock state (shellFor applies them last);
//   3. the tier's own grid; 4. the rail only with navAt "inline" (shellFor; Sidebar.tsx `rail = collapsed && !drawer`);
//   5. rail: only {runtime: sidebar} changes (to --sidebar-w-collapsed);
//   6. the dock track: var(--dock-cur) only while Ask is open AND the tier's ask is "push" AND no focus state is on.
import { CURRENT, EDGES, type TIER_IDS } from '@kit/theme/v3/catalogue';
import { buildFull, FULL_SHELL } from '@kit/theme/v3/documents';
import { canonicalText, readReadyMade, resolve, shellFor, type Normalized } from '@kit/theme/v3/read';

export type TierId = (typeof TIER_IDS)[number];
export type RegionId = 'notice' | 'side' | 'top' | 'line' | 'main' | 'dock';
export type Track = 'fr' | '0' | 'auto' | { token: string } | { runtime: 'sidebar' | 'dock' };
export type AskMode = 'sheet' | 'overlay' | 'push' | 'page' | 'none';

/** One tier as normalize leaves it (every key concrete). */
export interface ShellTier {
  areas: (RegionId | '.')[][];
  cols: Track[];
  rows: Track[];
  ask: AskMode;
  navAt: 'inline' | 'drawer';
  railDefault: 'default' | 'expanded' | 'collapsed';
  nav: 'list' | 'rail' | 'strip' | 'menu' | 'tabs' | 'none';
  tabbar: 'tabs' | 'none';
  /** The parts of the top bar it draws (v3/catalogue.ts ZONE_IDS; TopBar.tsx `zones`). */
  topbar: readonly string[];
}
/** A normalized shell: `{ edges, tiers, states }` with every tier concrete (normalize expands "inherit"). */
export type ShellDoc = Normalized;

/** The controller's state the grid reads. */
export interface ShellState {
  /** railCollapsed()'s answer (the person, the AI-page rule, the tier default). */
  rail: boolean;
  focus: boolean;
  /** An incident nobody may close is showing (notices.tsx useNoticePinned). */
  pinned: boolean;
  askOpen: boolean;
  /** No nav is drawn at this tier (its nav mode "none", or "tabs" inline): the sidebar track is 0. */
  navOff?: boolean;
}
export interface ShellGridOut {
  tier: TierId;
  areas: string;
  cols: string[];
  rows: string[];
  /** The parts drawn outside the grid (position: fixed) in this state. */
  outside: { side: 'drawer' | null; dock: 'sheet' | 'overlay' | null; tabbar: boolean };
  /** The resolved tier as the document says it (ask, navAt, railDefault, nav, tabbar). */
  def: ShellTier;
}

/** The edges are FULL's, fixed; the reader refuses any other value. These are the
 *  shell's media queries, the only ones the controller reads (useMedia), so the grid's tier and the controller agree. */
export const EDGE = { tablet: EDGES.tablet.def, desktop: EDGES.desktop.def, wide: EDGES.wide.def } as const;
export const PHONE_QUERY = `(width < ${EDGE.tablet}px)`;
export const WIDE_QUERY = `(width >= ${EDGE.desktop}px)`;
export const XL_QUERY = `(width >= ${EDGE.wide}px)`;

/** The tier the controller's three media answers name (phone < 768 <= tablet < 1280 <= desktop < 1560 <= wide). */
export const tierOfMedia = (m: { phone: boolean; wide: boolean; xl: boolean }): TierId =>
  m.phone ? 'phone' : !m.wide ? 'tablet' : m.xl ? 'wide' : 'desktop';
export function tierOfWidth(width: number): TierId {
  return tierOfMedia({ phone: width < EDGE.tablet, wide: width >= EDGE.desktop, xl: width >= EDGE.wide });
}

let full: Normalized | null = null;
/** FULL, through the same reader every theme goes through (readReadyMade: proposal strictness, then normalize). Read on
 *  first use, never at module load. A FULL the reader refuses is a build error, never a runtime fallback. */
export function fullDocument(): Normalized {
  if (full) return full;
  const r = readReadyMade(canonicalText(buildFull(CURRENT)));
  if (!r.ok) throw new Error(`FULL refused by the v3 reader: ${r.code} at ${r.path}`);
  return (full = r.value);
}
const NO_SERVED = { pages: new Set<string>(), destinations: new Set<string>(), blocks: new Set<string>() };
/** The normalized shell of a normalized document (resolve step 7; "account" expands from FULL, the ready-made). */
export function shellOf(doc: Normalized): ShellDoc {
  return resolve(doc, fullDocument(), NO_SERVED, CURRENT, 'desktop', {}).shell;
}
/** The resolved layout tokens of a normalized document (the frame's lengths, shell/frame.ts frameOf reads them). The
 *  person's own sidebar width is not passed in: the shell controller puts the person's drag first itself. */
export function tokensOf(doc: Normalized): unknown {
  return resolve(doc, fullDocument(), NO_SERVED, CURRENT, 'desktop', {}).tokens;
}
let fullShellDoc: ShellDoc | null = null;
/** FULL's shell (the fallback shell and the default), straight from the written-out FULL_SHELL with its one "inherit"
 *  tier filled in: a Hub without a theme never pays for the reader. shellGrid.test.ts holds it to what the reader gives. */
export function fullShell(): ShellDoc {
  if (fullShellDoc) return fullShellDoc;
  const f = FULL_SHELL as unknown as { tiers: Record<TierId, ShellTier> };
  return (fullShellDoc = Object.freeze({ ...f, tiers: Object.freeze({ ...f.tiers, wide: f.tiers.desktop }) }) as unknown as ShellDoc);
}

const css = (t: Track, o: { rail: boolean; dockOn: boolean; navOff: boolean }): string => {
  if (t === 'fr') return 'minmax(0, 1fr)';
  if (t === '0') return '0';
  if (t === 'auto') return 'auto';
  if ('token' in t) return t.token === 'topbar-h' ? 'var(--topbar-h, 60px)' : `var(--${t.token})`;
  if (t.runtime === 'sidebar') return o.navOff ? '0' : o.rail ? 'var(--sidebar-w-collapsed)' : 'var(--sidebar-w, 242px)';
  return o.dockOn ? 'var(--dock-cur)' : '0';
};
const areasCss = (a: readonly (readonly string[])[]): string => a.map((row) => `"${row.join(' ')}"`).join(' ');

/** FULL's Ask mode at a tier (sheet on phones, overlay 768-1279, push from 1280). */
const fullAsk = (tier: TierId): AskMode => (tier === 'phone' ? 'sheet' : tier === 'tablet' ? 'overlay' : 'push');

/**
 * What the shell draws of a tier: one answer the grid, the controller and the regions all read.
 * - ask "page" is not drawn yet: FULL's mode for the tier. "none" draws no dock at all (no track, nothing fixed).
 * - navAt: the sidebar's place is still set by width in CSS (the phone drawer slides by media), so a
 *   phone draws the drawer and a wider tier the inline sidebar, whatever the tier says.
 * - tabbar: the tab bar's CSS is the phone's only, so a wider tier draws none; a phone draws what its tier says.
 * FULL and SIMPLE say exactly this, so they draw unchanged.
 */
export function drawnTier(def: ShellTier, tier: TierId): ShellTier {
  const phone = tier === 'phone';
  const ask = def.ask === 'page' ? fullAsk(tier) : def.ask;
  const navAt = phone ? 'drawer' : 'inline';
  const tabbar = phone ? def.tabbar : 'none';
  return ask === def.ask && navAt === def.navAt && tabbar === def.tabbar ? def : { ...def, ask, navAt, tabbar };
}

/** Whether the tier's own areas (its grid before any state patch) place `region`. */
export const placesRegion = (def: ShellTier, region: RegionId): boolean => def.areas.some((row) => row.includes(region));

/** The grid of `shell` at `tier` under the controller's state. */
export function shellGrid(shell: ShellDoc, tier: TierId, st: ShellState): ShellGridOut {
  const def = drawnTier((shell.tiers as unknown as Record<TierId, ShellTier>)[tier], tier);
  const drawer = def.navAt === 'drawer';
  const rail = st.rail && !drawer && !st.focus;
  const g = shellFor(shell, tier, { rail, focus: st.focus, pinned: st.pinned }) as unknown as ShellTier;
  // A drawer is drawn outside the grid, so a sidebar track the tier still lists stays 0.
  const o = { rail, dockOn: st.askOpen && def.ask === 'push' && !st.focus, navOff: !!st.navOff || drawer };
  return {
    tier,
    areas: areasCss(g.areas),
    cols: g.cols.map((x) => css(x, o)),
    rows: g.rows.map((x) => css(x, o)),
    outside: {
      side: drawer ? 'drawer' : null,
      dock: st.askOpen && !st.focus && (def.ask === 'sheet' || def.ask === 'overlay') ? def.ask : null,
      // The tab bar hides while Ask is open (BottomNav.tsx) and in focus (AppShell.module.css .focus .bottom).
      tabbar: def.tabbar !== 'none' && !st.focus && !st.askOpen,
    },
    def,
  };
}

/** The shell element's grid style. */
export const gridStyle = (g: ShellGridOut) => ({
  gridTemplateAreas: g.areas,
  gridTemplateColumns: g.cols.join(' '),
  gridTemplateRows: g.rows.join(' '),
});
