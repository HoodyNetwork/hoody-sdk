// The shell frame's lengths for the JS: the shell's side of the kit's frame geometry (kit/geometry/frame.ts, the one
// source of the numbers: FULL's values, the ranges and steps, the fixed shell numbers). A theme sets the frame through
// its layout tokens (kit/theme/v3: layout.tokens, resolved): the sidebar width, the rail width, the top bar height, the
// AI rail width and the two content widths. Look seeds never set any of them (kit/theme/geometry.ts KEPT_GEOMETRY).
// Precedence for the sidebar width: the width the person dragged (remembered on this device; the shell controller puts
// it first), then the theme's layout token, then FULL's; each fitted to its range and step. The other tokens have no
// personal value. The phone's top bar keeps tokens.css's 48 px below FRAME_FIXED.phoneBelow whatever the theme says.
// This file adds only what the shell needs on top: FULL's frame as one frozen value (compared by identity: FULL's frame
// writes nothing), a resolved document's tokens read into a frame, and the root properties a frame writes.
import {
  FRAME_FIXED,
  FRAME_TOKENS as KIT_TOKENS,
  FULL_FRAME as KIT_FULL,
  fitToken,
  frameCss,
  sidebarRange as kitSidebarRange,
  type FrameToken,
  type FrameValues,
} from '@kit/geometry/frame';

import { STRIP_W } from './areas';

export type { FrameToken };
export type FrameTokens = FrameValues;
export const FRAME_TOKENS = Object.keys(KIT_TOKENS) as FrameToken[];

/** FULL's frame (tokens.css). */
export const FULL_FRAME: FrameTokens = Object.freeze({ ...KIT_FULL });
/** Full's browser layout. Authored documents keep the kit's geometry defaults. */
export const MENU_FRAME: FrameTokens = Object.freeze({ ...KIT_FULL, 'sidebar-w': 242, 'sidebar-w-collapsed': STRIP_W, 'topbar-h': 60 });

/** The expanded sidebar's range under FULL's frame, which its edge handle drags within and this device remembers. */
export const SIDEBAR = Object.freeze(kitSidebarRange(FULL_FRAME));
/** FULL's rail width (--sidebar-w-collapsed). */
export const RAIL_W = FULL_FRAME['sidebar-w-collapsed'];
/** Below this window width the top bar is tokens.css's phone height (48 px), whatever the theme's --topbar-h. */
export const PHONE_TOPBAR_BELOW = FRAME_FIXED.phoneBelow;

/** The frame of a resolved document's `tokens` (kit/theme/v3 resolve): each known token fitted to its range and step
 *  (kit fitToken); a missing or non-number token is FULL's. Unknown names are left out. Absent tokens, or tokens that
 *  all equal FULL's: FULL's frame itself. */
export function frameOf(tokens: unknown): FrameTokens {
  if (tokens === null || typeof tokens !== 'object' || Array.isArray(tokens)) return FULL_FRAME;
  const t = tokens as Record<string, unknown>;
  const out = {} as Record<FrameToken, number>;
  let same = true;
  for (const n of FRAME_TOKENS) {
    out[n] = fitToken(n, t[n]);
    if (out[n] !== FULL_FRAME[n]) same = false;
  }
  return same ? FULL_FRAME : Object.freeze(out);
}

/** The sidebar's drag range under a frame: the theme's width is the default (what a person who never dragged sees,
 *  and what Enter on the handle goes back to). FULL's width: the one SIDEBAR value. */
export function sidebarRange(f: FrameTokens): { min: number; max: number; def: number } {
  return f === FULL_FRAME || f['sidebar-w'] === SIDEBAR.def ? SIDEBAR : kitSidebarRange(f);
}

/** The custom properties a frame sets on the document root beyond FULL's (kit frameCss: tokens.css stays the source
 *  of FULL's; never the sidebar width, never the top bar height below the phone edge). FULL's frame sets none. */
export function rootFrameProps(f: FrameTokens, viewportWidth: number): Readonly<Record<string, string>> {
  if (f === MENU_FRAME) return {
    '--sidebar-w-collapsed': `${f['sidebar-w-collapsed']}px`,
  };
  return f === FULL_FRAME ? {} : frameCss(f, viewportWidth);
}
