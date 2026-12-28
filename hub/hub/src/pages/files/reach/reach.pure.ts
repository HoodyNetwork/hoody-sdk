// From something that holds files to the files themselves: where a press leads, how a path is shown, and why its files cannot be
// opened. No React and no reads; reach.tsx and ways.tsx draw it, and the Storage tab, the shared folders, an extract, an upload
// and the transfers all go through them, so all of them lead the same way.
import { computerHandle, computerSel, computerStanding } from '@core';
import { links } from '../hrefs';
import { blockedPath, cleanPath, paneHref, panesOf, type Blocked, type PaneKey } from '../logic';

/** A computer as a link names it. */
export interface LinkedComputer { readonly id: string; readonly name?: string | undefined }
const handleOf = (c: LinkedComputer): string => computerHandle({ id: c.id, name: c.name || c.id.slice(-4) });

const paneShows = (search: Readonly<Record<string, string>>, k: PaneKey, c: LinkedComputer): boolean => {
  const at = panesOf(search)[k];
  return at.id ? at.id === c.id : at.handle === handleOf(c) || at.handle === computerSel({ id: c.id, name: c.name ?? '' });
};
/** The pane a folder of `c` opens in on the Files page: the second one only while two are shown and it alone shows that
 *  computer, so a press under one pane never takes the other one's folder. */
export const paneFor = (search: Readonly<Record<string, string>>, c: LinkedComputer, two: boolean): PaneKey =>
  two && !paneShows(search, 'a', c) && paneShows(search, 'b', c) ? 'b' : 'a';
/** Whether that pane shows this very folder already. */
export function showsFolder(at: string, search: Readonly<Record<string, string>>, c: LinkedComputer, path: string, two: boolean): boolean {
  if (at !== links.list || search.tab || search.place) return false;
  const pane = paneFor(search, c, two);
  const now = panesOf(search)[pane];
  return paneShows(search, pane, c) && !now.home && now.path === path;
}

/** Browse with that folder of that computer. On the Files page the other pane and the page's own choices stay, and whatever
 *  tab is open closes; from any other page it is the plain link. The computer is named by its id too, so no other computer of
 *  the same name opens. `select`: the row to mark there. */
export function browseHref(at: string, search: Readonly<Record<string, string>>, c: LinkedComputer, path: string, o: { readonly select?: string | undefined; readonly two?: boolean } = {}): string {
  const handle = handleOf(c);
  if (at !== links.list) return `${links.at(handle, path)}${o.select ? `&select=${encodeURIComponent(o.select)}` : ''}&cid=${encodeURIComponent(c.id)}`;
  const { tab: _tab, side: _side, share: _share, place: _place, ...rest } = search;
  const pane = paneFor(rest, c, o.two === true);
  const href = paneHref(rest, pane, { handle, path, id: c.id });
  // Where one pane shows at a time (a phone), the one picked is the one shown.
  return `${href}${pane === 'b' ? '&side=b' : ''}${o.select ? `&${pane}sel=${encodeURIComponent(o.select)}` : ''}`;
}

/** Why a computer's files can't be looked at from here now: `elsewhere`, it is in no realm shown (the list was read whole and
 *  lacks it), or it isn't running; null when they can. One the list may still lack is no reason: a pane finds it by its id. */
export function computerWhy(list: { readonly rows: readonly { readonly id: string; readonly status: string }[] | null; readonly complete: boolean }, id: string): 'elsewhere' | 'notRunning' | null {
  const row = list.rows?.find((x) => x.id === id);
  if (!row) return list.rows !== null && list.complete ? 'elsewhere' : null;
  return computerStanding(row) === 'running' ? null : 'notRunning';
}

/** What the files program said of a folder asked for by its path (data.ts useServed); undefined: not asked. */
export type Served = 'wait' | 'yes' | 'gone' | 'refused' | 'failed';
/** Why the files of a folder cannot be opened. `opening`, `broken`, `closing`, `closed`, `unknown`: what its row says of it;
 *  `stale`: the list it is from could not be read again; `path`: no path to go to; `bucket`: storage whose folders are found by
 *  a bucket's name, which the Hub doesn't know; `storage`: its storage is not listed, so it may be one of those; `gone`,
 *  `refused`, `failed`: the files program's own answer for that path; else what the Hub can't address (logic.ts Blocked). */
export type WhyNot = 'opening' | 'broken' | 'closing' | 'closed' | 'unknown' | 'stale' | 'path' | 'bucket' | 'storage' | 'gone' | 'refused' | 'failed' | Blocked;

/** An absolute path below the top folder, written as Files writes it, or null: never another path in its place. */
export const folderAt = (path: string | null | undefined): string | null => {
  const clean = path && path.startsWith('/') ? cleanPath(path) : null;
  return clean !== null && clean !== '/' && clean === path!.replace(/\/+$/, '') ? clean : null;
};

/** The answer for a folder that should be there at `path`: null, its files open; 'wait', not known yet. */
export function pathWhy(path: string | null | undefined, served: Served | undefined): WhyNot | 'wait' | null {
  const at = folderAt(path);
  if (at === null) return 'path';
  const blocked = blockedPath(at);
  if (blocked) return blocked;
  return served === undefined || served === 'wait' ? 'wait' : served === 'yes' ? null : served;
}

/** Storage found by a bucket's name: the program lists nothing at its top without one. */
const BY_BUCKET: ReadonlySet<string> = new Set(['s3']);
const STATUS: Readonly<Record<string, WhyNot | null>> = { active: null, mounting: 'opening', error: 'broken', unmounting: 'closing', unmounted: 'closed' };

/** What the computer's own list says of an open folder: why its files can't be opened, or null (its path decides, pathWhy).
 *  Only a state that says open is open. `fresh`: the list was read, and its last read didn't fail; `type`: the kind of its
 *  storage, null when that isn't listed. */
export function mountWhy(status: string, type: string | null, fresh: boolean): WhyNot | null {
  if (!fresh) return 'stale';
  const said = Object.hasOwn(STATUS, status) ? STATUS[status]! : 'unknown';
  if (said !== null) return said;
  return type === null ? 'storage' : BY_BUCKET.has(type) ? 'bucket' : null;
}
