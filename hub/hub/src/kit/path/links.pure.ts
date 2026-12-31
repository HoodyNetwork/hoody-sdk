// Where a file or folder of a computer can be opened: the plain addresses of the computer's files program (`files-1`), and the Hub's
// own pages. One place for all of them, so a path in a chat and a row in Files lead to the same address. Pure: no page, no read.
//
//   fileAddress(at, path, kind)   an address of the computer's files program, each part of the path percent-encoded; '' when there is
//                                 none (no server known, a name that can't be sent back as it is, or a path the program reads as its own).
//     page      what a browser shows best: a web page, a picture, a PDF, a sound or a video at the file's own address, any other file on
//               the program's read-only page (`?view`), a folder as its listing. A stored web page is answered in a sandbox without
//               scripts, see `scriptsOff`.
//     edit      the program's editor (`?edit`): text only.
//     download  the file, saved; zip: a folder as one .zip.
//   filesHref(…)                  the Hub's Files page at a folder, a row of it, its preview (at a line) or a terminal there.
//   filesShows(path)              whether the Files page can show that path (its own rule, pages/files logic.ts blockedPath).
import { FILES_ALIASES, lossyName, partsOfPath, pathPartsProblem, portAddress } from '@core';

/** The computer a path lies on. */
export interface PathComputer { readonly id: string; readonly project: string; readonly server?: string | undefined }
export type AddressKind = 'page' | 'edit' | 'download' | 'zip';

const SHOWN = /.\.(?:png|jpe?g|gif|webp|avif|bmp|ico|pdf|mp4|webm|ogv|mp3|ogg|oga|opus|wav|flac)$/i;
/** Names no text editor and no browser page can show: archives, programs, office files, and sounds and videos not every browser plays. */
const SEALED = /.\.(?:zip|gz|tgz|tar|bz2|xz|zst|7z|rar|jar|iso|img|bin|exe|dll|so|dylib|o|a|class|pyc|wasm|db|sqlite3?|docx?|xlsx?|pptx?|od[tsp]|epub|psd|heic|tiff?|mov|m4[av]|avi|mkv|aac|woff2?|ttf|otf)$/i;
const PAGE = /.\.(?:html?|xhtml|svg)$/i;

/** A picture, PDF, sound or video: a browser shows it at its own address, and no text page can. */
export const isMedia = (path: string): boolean => SHOWN.test(path);
/** Whether the name leaves it open that the file is text: the editor is offered then, and says itself when it is not. */
export const isText = (path: string): boolean => !SHOWN.test(path) && !SEALED.test(path);
/** What the Board opens a file or folder on: a folder's listing, a text file in the editor, a picture, sound or video at its own
 *  address (`page`). A PDF goes by its folder (`instead`), as browsers refuse to show one inside the Board's sandboxed frame, and so
 *  does an archive, a program or the like. */
export type BoardPlace = { readonly view: 'folder' | 'editor' | 'page'; readonly path: string };
export function boardPlace(path: string, folder: boolean): { readonly open: BoardPlace; readonly instead: boolean } {
  if (folder) return { open: { view: 'folder', path }, instead: false };
  if (isText(path)) return { open: { view: 'editor', path }, instead: false };
  return isPdf(path) || !isMedia(path) ? { open: { view: 'folder', path: parentOf(path) }, instead: true } : { open: { view: 'page', path }, instead: false };
}
const isPdf = (path: string): boolean => /\.pdf$/i.test(path);
/** A web page or drawing whose own scripts don't run at its address. */
export const scriptsOff = (path: string): boolean => /.\.(?:html?|xhtml)$/i.test(path);

/** First parts the program keeps for itself at its top. */
const kept = (parts: readonly string[]): boolean =>
  (parts[0] === 'api' && parts[1] === 'v1') || parts[0] === '__hoody-files__' || !!parts[0]?.startsWith('hoody-files-assets_');

/** Whether the program answers this path itself, so no window of it can show the file there. */
export const keptPath = (path: string): boolean => kept(partsOfPath(path) ?? []);

export function fileAddress(at: PathComputer, path: string, folder: boolean, kind: AddressKind): string {
  const parts = partsOfPath(path);
  if (!at.server || !parts || parts.length === 0 || pathPartsProblem(parts) !== null || parts.some(lossyName)) return '';
  const base = portAddress({ id: at.project }, { id: at.id, server_name: at.server }, 1, 'files');
  if (!base.startsWith('https://')) return '';
  const root = base.replace(/\/+$/, '');
  const way = parts.map(encodeURIComponent).join('/');
  if (kind === 'download' || kind === 'zip') {
    // The first part may be one of the program's own commands there, which would answer something else than the file.
    if (FILES_ALIASES.includes(parts[0]!) || parts[0] === 'health') return '';
    return `${root}/api/v1/files/${way}${kind === 'zip' ? '?zip&download=1' : '?download=1'}`;
  }
  if (kept(parts)) return '';
  if (kind === 'edit') return `${root}/${way}?edit`;
  return folder || SHOWN.test(path) || PAGE.test(path) ? `${root}/${way}` : `${root}/${way}?view`;
}

const FILES = '/files';
export const parentOf = (p: string): string => (p.lastIndexOf('/') <= 0 ? '/' : p.slice(0, p.lastIndexOf('/')));
export const nameOf = (p: string): string => p.slice(p.lastIndexOf('/') + 1);

/** The Files address a choice opens: pane A on the computer at `path`, optionally a row and a one-time ask. `cid`, the
 *  computer's exact id, makes Files open that computer only (never another with the same handle). `line`: the preview starts there. */
export function filesHref(handle: string, path: string, more: { cid?: string; select?: string; open?: 'preview' | 'here'; line?: number | undefined } = {}): string {
  const q = new URLSearchParams({ computer: handle });
  if (more.cid) q.set('cid', more.cid);
  if (path !== '/') q.set('path', path);
  if (more.select) q.set('select', more.select);
  if (more.open) q.set('open', more.open);
  if (more.line !== undefined && more.open === 'preview') q.set('line', String(more.line));
  return `${FILES}?${q.toString()}`;
}

/** The deepest path the Files page opens, and what it can't send as one part. */
const DEPTH = 8;
const BAD_PART = /[/\\%\u0000-\u001f\u007f]/;
export function filesShows(path: string): boolean {
  const parts = partsOfPath(path);
  if (!parts || pathPartsProblem(parts) !== null || parts.length > DEPTH) return false;
  if (parts.some((p) => p.length > 256 || BAD_PART.test(p) || lossyName(p))) return false;
  return !(parts.length > 0 && (FILES_ALIASES.includes(parts[0]!) || parts[0] === 'health'));
}

/** Who can open an address of the computer today, from the fields its list row carries (the Computers page's rule, pages/computers
 *  logic.ts access): `open`, no access rules, so anyone with the address; `rules`, rules stand; null, not known. */
export function whoOf(row: object | null | undefined): 'open' | 'rules' | null {
  if (!row) return null;
  const { proxy_permissions_scope: scope, has_proxy_permissions: has } = row as { readonly has_proxy_permissions?: unknown; readonly proxy_permissions_scope?: unknown };
  if (scope === 'computer' || scope === 'project' || scope === 'both') return 'rules';
  if (scope === 'none') return 'open';
  if (scope === 'unknown' || typeof has !== 'boolean') return null;
  return has ? 'rules' : 'open';
}
