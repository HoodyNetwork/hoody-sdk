// A page of the Hub drawn inside a box of another page (a tile of the Board), not in the shell's content area.
//
// Contract, in plain words:
//   - PageBoxContext is the box around such a page: how wide it is and when that changes. null: the page stands in the shell.
//   - useMedia and useIsPhone as pages read them answer for the box: a page in a narrow tile takes its phone form, whatever
//     the window's width. Questions that are not about width (a coarse pointer, the height) are the window's. The kit's own
//     windows, menus and lists open over the whole Hub and go on asking the window (kit/media.ts, kit/overlays/shared.ts).
//   - What a page does to the whole Hub (its keys, focus mode, the name for the way back) stands aside while it is in a box:
//     the shell's hooks ask useInPageBox().
import { createContext, type ComponentType, useCallback, useContext, useMemo, useSyncExternalStore } from 'react';
import { useMedia as useWindowMedia } from './media';
import { PHONE_QUERY } from './overlays/shared';
import { PageBoxContext } from './pageRegion';
import type { PixelSignName } from './PixelSign';
import { placeOnly } from './windowParams';

export { type PageBox, PageBoxContext, useInPageBox, usePageFocus, usePagePart, usePageRegion } from './pageRegion';

const never = (): (() => void) => () => {};
const LESS = /^\(\s*(?:width\s*<\s*([\d.]+)px|max-width\s*:\s*([\d.]+)px)\s*\)$/;
const MORE = /^\(\s*(?:width\s*>=\s*([\d.]+)px|min-width\s*:\s*([\d.]+)px)\s*\)$/;

/** One question of a media query answered for a width: null when it is about something else. */
function ofWidth(part: string, width: number): boolean | null {
  const less = LESS.exec(part);
  if (less) return less[1] !== undefined ? width < Number(less[1]) : width <= Number(less[2]);
  const more = MORE.exec(part);
  return more ? width >= Number(more[1] ?? more[2]) : null;
}

/** The parts of a query joined by "and": those about the width, and the rest for the window. */
export function splitQuery(query: string): { width: string[]; rest: string } {
  if (query.includes(',')) return { width: [], rest: query };
  const parts = query.split(/\s+and\s+/).map((x) => x.trim());
  return { width: parts.filter((x) => ofWidth(x, 0) !== null), rest: parts.filter((x) => ofWidth(x, 0) === null).join(' and ') };
}

/** Matches a media query and follows it; in a box, its questions about the width are asked of the box. */
export function usePageMedia(query: string): boolean {
  const box = useContext(PageBoxContext);
  const { width, rest } = useMemo(() => (box ? splitQuery(query) : { width: [], rest: query }), [box, query]);
  const read = useCallback(() => !box || width.every((x) => ofWidth(x, box.width())), [box, width]);
  const fits = useSyncExternalStore(box?.subscribe ?? never, read, read);
  // 'all' matches every window: a query about the width alone is the box's.
  const other = useWindowMedia(rest || 'all');
  return fits && (rest === '' || other);
}

/** Choose the compact layout of a page: a narrow window, or a narrow box. */
export const usePagePhone = (): boolean => usePageMedia(PHONE_QUERY);

/** A page that can stand in a tile. */
export interface TilePage {
  readonly id: string;
  /** In the Hub's language. */
  readonly title: string;
  /** Its path, and that of every place in it: '/logs'. */
  readonly path: string;
  readonly sign: PixelSignName;
}

/** The page a path belongs to. */
export const tilePageAt = (pages: readonly TilePage[], path: string): TilePage | undefined => {
  const at = path.split(/[?#]/)[0]!.toLowerCase();
  return pages.find((p) => at === p.path.toLowerCase() || at.startsWith(`${p.path.toLowerCase()}/`));
};

/** The Board putting a page on its active Board, once: `/board?tile=<place>&label=<name>`. The window that stands open there
 *  is not part of the place. */
export function pageTileLink(place: string, name: string): string {
  return `/board?${new URLSearchParams({ tile: placeOnly(place), label: name }).toString()}`;
}

export interface PageInTileProps {
  /** Where the page is: '/logs?computer=x'. */
  path: string;
  /** It went to another of its places; never for a window that opened in it. */
  onMoved: (path: string) => void;
  /** Out of sight: the page rests (it reads nothing again) and shows as it was when it comes back. */
  hidden?: boolean;
  /** Whether it holds words that would be lost: read when the tile is about to go. */
  held?: { current: (() => boolean) | null };
  /** Filled while the page stands: the step back inside the tile, null when it is at its first place. Read when a menu opens. */
  back?: { current: (() => (() => void) | null) | null };
  /** A link in it opened another page in the Hub: that page's place. */
  onLeft?: (path: string) => void;
}

/** What a page that shows other pages in tiles gets from the app: which there are, and the part that draws one. */
export interface PageTiles {
  readonly pages: readonly TilePage[];
  readonly View: ComponentType<PageInTileProps>;
}
export const PageTilesContext = createContext<PageTiles | null>(null);
export const usePageTiles = (): PageTiles | null => useContext(PageTilesContext);
