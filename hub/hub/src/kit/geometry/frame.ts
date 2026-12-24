// The frame's geometry, in one place: the lengths the shell frame and the list-detail layout size boxes with, which
// tokens.css draws (`:root`, "Layout") and which the JS read as numbers. The CSS keeps its tokens; the JS copies
// (AppShell.tsx's SIDEBAR / RAIL_W / RAIL_SNAP / SIDEBAR_PAGE_MIN / OVERLAY_PAGE_MIN, ListDetailPage.tsx's LIST_MIN /
// LIST_MAX / SEP / DETAIL_MIN / STACK_MAX_PX / XS_PX) read from here instead (frame.test.ts holds every copy equal
// until they import it).
//
// Who may set what:
// - FRAME_TOKENS are the frame tokens a theme document's `layout.tokens` may set, each a number with a range and a
//   step. A look made from seeds still may not (they are KEPT in kit/theme/geometry.ts; frame.test.ts checks it).
// - FRAME_FIXED are not theme tokens yet: the tier edges, the phone top bar height (48 below 600: a theme's
//   `topbar-h` does not move it), the drag snap and the page room the shell keeps.
// - Precedence for the sidebar width: the person's dragged width > the theme's `sidebar-w` > FULL's. For every other
//   frame token: the theme's value > FULL's.
// - STACK_MAX_PX is derived (list min + separator + detail min - 1). CSS needs it as a literal (an @container query
//   cannot read a custom property), so a theme's tokens cannot move that breakpoint; frame.test.ts pins the literal in
//   ListDetailPage.module.css to it.
// Pure: no imports, no DOM. Lengths are CSS px.

export interface FrameRange {
  /** FULL's value (tokens.css). */
  readonly def: number;
  readonly min: number;
  readonly max: number;
  /** A theme value is rounded to `min + k * step`. */
  readonly step: number;
}

/** The frame tokens a theme's `layout.tokens` may set, keyed without the leading `--`. */
export const FRAME_TOKENS = {
  'sidebar-w': { def: 240, min: 200, max: 360, step: 4 },
  'sidebar-w-collapsed': { def: 56, min: 48, max: 72, step: 4 },
  // 80: the tallest a built-in look draws is studio's 76 (kit/themes/studio.css); frame.test.ts holds every look's
  // frame tokens inside these ranges, so no built-in look's value is ever clamped.
  'topbar-h': { def: 56, min: 44, max: 80, step: 4 },
  'rail-w': { def: 280, min: 240, max: 360, step: 4 },
  'content-max': { def: 1600, min: 960, max: 2400, step: 40 },
  'content-max-centered': { def: 1440, min: 960, max: 2400, step: 40 },
} as const satisfies Record<string, FrameRange>;
export type FrameToken = keyof typeof FRAME_TOKENS;
export type FrameValues = { readonly [K in FrameToken]: number };

/** Fixed for now: not theme tokens. */
export const FRAME_FIXED = {
  /** Tier edges (AppShell's useMedia calls and the 768 phone media). A document cannot move them yet. */
  edges: { tablet: 768, desktop: 1280, wide: 1560 },
  /** Below this window width the top bar is `phoneTopbarH` whatever the theme says (tokens.css `@media (width < 600px)`). */
  phoneBelow: 600,
  phoneTopbarH: 48,
  /** From this window width on the top bar names the chosen realm at its full room (shell/Switchers.module.css, `.realmName`). */
  realmNamedFrom: 1024,
  /** A drag (or key) that leaves less than this draws the rail. */
  railSnap: 128,
  /** The page always keeps this much beside the expanded sidebar. */
  sidebarPageMin: 480,
  /** What the overlaying dock (768-1279) always leaves of the page beside the sidebar. */
  overlayPageMin: 288,
  /** The dock's width while the person has not set one: push at desktop / wide, the overlay at tablet. */
  dockDefault: { tablet: 400, desktop: 360, wide: 400 },
} as const;

const LIST_MIN = 280;
const SEP = 6;
const DETAIL_MIN = 560;
/** The list-detail layout (ListDetailPage.tsx; `--pane-list-min`, `--ld-sep` and `--detail-min` in the CSS). */
export const LIST_DETAIL = {
  listMin: LIST_MIN,
  listMax: 560,
  sep: SEP,
  detailMin: DETAIL_MIN,
  /** Under this content width a detail header wraps (`@container content (width < 600px)`). */
  xs: 600,
} as const;
/** Under this page width (list + separator + detail - 1) the list-detail page is one pane; `ldpage` in the CSS. */
export const STACK_MAX_PX = LIST_MIN + SEP + DETAIL_MIN - 1;

/** FULL's frame: every FRAME_TOKENS default (frame.test.ts holds the two equal). */
export const FULL_FRAME: FrameValues = {
  'sidebar-w': 240,
  'sidebar-w-collapsed': 56,
  'topbar-h': 56,
  'rail-w': 280,
  'content-max': 1600,
  'content-max-centered': 1440,
};

const isToken = (k: string): k is FrameToken => Object.prototype.hasOwnProperty.call(FRAME_TOKENS, k);

/** A theme value inside its range, on its step; anything that is not a finite number is FULL's value. */
export function fitToken(name: FrameToken, v: unknown): number {
  const r: FrameRange = FRAME_TOKENS[name];
  if (typeof v !== 'number' || !Number.isFinite(v)) return r.def;
  const c = Math.min(r.max, Math.max(r.min, v));
  return Math.min(r.max, r.min + Math.round((c - r.min) / r.step) * r.step);
}

/** The frame a theme draws: its `layout.tokens` over FULL's (unknown keys ignored, values fitted), then the person's
 *  dragged sidebar width over both (drag > theme > FULL). */
export function resolveFrame(themeTokens?: Readonly<Record<string, unknown>> | null, personal?: { readonly sidebarW?: number } | null): FrameValues {
  const out = { ...FULL_FRAME } as Record<FrameToken, number>;
  for (const [k, v] of Object.entries(themeTokens ?? {})) if (isToken(k)) out[k] = fitToken(k, v);
  const dragged = personal?.sidebarW;
  if (typeof dragged === 'number' && Number.isFinite(dragged)) out['sidebar-w'] = Math.min(FRAME_TOKENS['sidebar-w'].max, Math.max(FRAME_TOKENS['sidebar-w'].min, Math.round(dragged)));
  return out;
}

/** The sidebar drag range: FULL's limits, the theme's width as the default (what a reset or a first visit draws). */
export function sidebarRange(frame: FrameValues = FULL_FRAME): { min: number; max: number; def: number } {
  const r = FRAME_TOKENS['sidebar-w'];
  return { min: r.min, max: r.max, def: frame['sidebar-w'] };
}

/** The expanded sidebar's drawn width: the width asked for, narrower when the window leaves the page less than
 *  `sidebarPageMin`, never under the range's min (AppShell: `min(w, max(min, vw - SIDEBAR_PAGE_MIN))`). vw 0 = unknown. */
export function sidebarDrawn(asked: number, vw: number): number {
  return vw > 0 ? Math.min(asked, Math.max(FRAME_TOKENS['sidebar-w'].min, vw - FRAME_FIXED.sidebarPageMin)) : asked;
}

/** The dock's widest width: the overlay (768-1279) leaves `overlayPageMin` beside the side column. */
export function dockMax(mode: 'push' | 'overlay' | 'sheet', vw: number, side: number, dockLimit: number): number {
  return mode === 'overlay' && vw > 0 ? Math.min(dockLimit, vw - side - FRAME_FIXED.overlayPageMin) : dockLimit;
}

/** The top bar height a window of width `vw` draws: the theme's above `phoneBelow`, the fixed phone height below. */
export function topbarFor(frame: FrameValues, vw: number): number {
  return vw > 0 && vw < FRAME_FIXED.phoneBelow ? FRAME_FIXED.phoneTopbarH : frame['topbar-h'];
}

/** The custom properties to write for a resolved frame (on the document element): only the tokens that differ from
 *  FULL, and never `--topbar-h` below `phoneBelow` (an inline value would beat the phone media rule). The dragged
 *  sidebar width is the shell's own inline `--sidebar-w`, so it is left out here. */
export function frameCss(frame: FrameValues, vw: number): Record<string, string> {
  const css: Record<string, string> = {};
  for (const k of Object.keys(FRAME_TOKENS) as FrameToken[]) {
    if (k === 'sidebar-w' || frame[k] === FULL_FRAME[k]) continue;
    if (k === 'topbar-h' && vw > 0 && vw < FRAME_FIXED.phoneBelow) continue;
    css[`--${k}`] = `${frame[k]}px`;
  }
  return css;
}
