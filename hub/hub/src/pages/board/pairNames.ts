// What a pair's window is called and where in its computer it is, as a person knows it. Pure.
//
//   - A port: its page ("/orders/12?tab=items"), nothing at its start. A program at its start: nothing. A file or a folder: the folder
//     it is in, since its own name is the window's. Never the host: its computer and its name stand beside this.
//   - The fragment (#...) is left out: it is a place inside the page. The whole address is one hover or one press away.
//   - Whole ids are shortened wherever text is made here (maskAddress): the Hub shows none.
import { maskAddress } from '@core';
import { isPortTile, isProgramTile, portPageOf } from './model/boards';
import type { PairTarget } from './model/pair';

export type Named = Pick<PairTarget, 'tile' | 'ask'>;

/** The path of a file or a folder the window shows or asks for, or null. */
function pathOf(w: Named): string | null {
  if (w.ask !== undefined) return w.ask;
  const path = isProgramTile(w.tile) && w.tile.program === 'files' ? w.tile.params?.path : undefined;
  return typeof path === 'string' ? path : null;
}

/** The folder a path is in ('/' and '~' are in none: themselves). */
export function folderOf(path: string): string {
  const clean = path.replace(/\/+$/, '');
  const cut = clean.lastIndexOf('/');
  return cut > 0 ? clean.slice(0, cut) : clean.startsWith('~') ? '~' : '/';
}

/** What a window is called: a file's or a folder's own name, else the tile's (`name`, tileInfo.pure.ts tileName). */
export function windowName(w: Named, name: string): string {
  const path = pathOf(w);
  return path === null ? name : maskAddress(path.split('/').filter(Boolean).at(-1) ?? path);
}

const plain = (page: string): string => { try { return decodeURI(page); } catch { return page; } };

/** Where in its computer the window is, or '' when there is nothing to add to its name. */
export function windowPlace(w: Named): string {
  const path = pathOf(w);
  if (path !== null) return path === '/' || path === '~' ? '' : maskAddress(folderOf(path));
  if (!isPortTile(w.tile)) return '';
  const page = portPageOf(w.tile).split('#', 1)[0] ?? '';
  return page === '/' ? '' : maskAddress(plain(page));
}

/** The whole address, as it may be shown. */
export const shownAddress = (href: string): string => maskAddress(href);
