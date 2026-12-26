// The resolved theme layout a composed page reads: the shell resolves the theme
// (kit/theme/v3/read.ts resolve) and provides its pages, its `layout.density` and whether a preview draws. Without a
// provider every composed page draws FULL's arrangement, so a page that adopts <Composed> draws what it drew before.
import { createContext, useContext, useMemo } from 'react';
import type { OwnConnections } from '../../theme/v3/connections';
import type { OwnEntry, Tile } from '../../theme/v3/tiles';
import type { Json } from '../../theme/v3/walk';
import { themeView } from './arrangement';

export interface ThemeLayout {
  /** resolve(...).pages: every page's arrangement, unserved blocks already left out. Null: FULL's. */
  pages: Readonly<Record<string, Json>> | null;
  /** resolve(...).asFull: the pages whose arrangement here is exactly FULL's (absent: none known). */
  asFull?: readonly string[];
  /** resolve(...).density: the theme's global table density ("default": none). */
  density: string;
  /** A preview of a theme draws: tables write nothing (DataTable `preview`). */
  preview: boolean;
  /** resolve(...).tiles and .own: the theme's tiles, placed in the arrangements as `<page>.<tile id>`, and the own data
   *  they read (absent: none). */
  tiles?: readonly Tile[];
  own?: readonly OwnEntry[];
  /** A preview's own data and what stands behind it (a kept theme's comes from its store). */
  connections?: OwnConnections;
  /** The theme's bar names neither the realm nor the computer: a page's head leaves them out too. */
  quiet?: boolean;
}

export const FULL_LAYOUT: ThemeLayout = { pages: null, density: 'default', preview: false };

export const ThemeLayoutContext = createContext<ThemeLayout>(FULL_LAYOUT);

/** The theme layout in force here (FULL's without a provider). */
export function useThemeLayout(): ThemeLayout {
  return useContext(ThemeLayoutContext);
}

/** The theme's default view of `page`, for the page's route precedence (kit/theme/v3/route.ts shownView, step 4). */
export function usePageThemeView(page: string): string {
  return themeView(useThemeLayout().pages as Record<string, Json> | null, page);
}

/** A page's arrangement under a theme, and whether a preview draws it. */
export interface ThemedPage {
  arrangement: Json;
  preview: boolean;
}

/** The theme's arrangement of `page`, or undefined when the page draws FULL's own: no theme, the default theme, or a
 *  theme that leaves the page as FULL has it (resolve's `asFull`). A page that arranges itself (Home's card order, a
 *  terminal's First steps place) then keeps doing so exactly as without a theme. */
export function useThemeArrangement(page: string): ThemedPage | undefined {
  const { pages, asFull, preview } = useThemeLayout();
  const arrangement = pages?.[page];
  const full = !pages || arrangement === undefined || !!asFull?.includes(page);
  return useMemo(() => (full ? undefined : { arrangement: arrangement!, preview }), [full, arrangement, preview]);
}
