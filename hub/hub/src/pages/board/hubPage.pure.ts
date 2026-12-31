// A page of the Hub as a Board tile: the web tile of that page's own address on this Hub, so an older Hub keeps the tile.
//
// Contract, in plain words:
//   - hubPageUrl(origin, path) is that address, '' when the path is no place of the Hub, is the Board itself (a Board never
//     stands in a Board) or gives an address a tile cannot keep. An open window is never kept (kit/windowParams.ts).
//   - hubPageOf(url, origin) is the path back, only for an address hubPageUrl could have made on this Hub's own origin; a
//     chat's address is a chat tile (links.pure.ts parseConvTileUrl), which is asked first.
import { placeOnly } from '@kit/windowParams';
import { cleanName, webUrl, type UrlTile } from './model/boards';

const HUB_PAGE = '/auth/home';
const PLACE = /^\/[a-z][a-z0-9-]*(?:[/?]|$)/i;

/** The place itself: no window, no fragment. null: not a page a tile may show. */
export function hubPlace(path: string): string | null {
  if (!PLACE.test(path) || /^\/board(?:[/?#]|$)/i.test(path)) return null;
  return placeOnly(path);
}

export function hubPageUrl(origin: string, path: string): string {
  const place = origin ? hubPlace(path) : null;
  if (!place) return '';
  const url = `${origin}${HUB_PAGE}#${place}`;
  return webUrl(url) === url ? url : '';
}

export function hubPageOf(url: string, origin: string): string | null {
  const head = `${origin}${HUB_PAGE}#`;
  if (!origin || !url.startsWith(head)) return null;
  const path = url.slice(head.length);
  return hubPageUrl(origin, path) ? hubPlace(path) : null;
}

/** The tile of a page, or null when it cannot stand on a Board. */
export function hubPageTile(origin: string, path: string, name?: string): UrlTile | null {
  const url = hubPageUrl(origin, path);
  if (!url) return null;
  const label = name === undefined ? null : cleanName(name);
  return { url, ...(label ? { name: label } : {}) };
}
