// The Files page's pure rules: paths, what core can open today, the files program's listing, why a folder could not
// be read, and the URL of the two panes. No React, no I/O.
//
// Contract, in plain words:
//   - A path is '/' or '/part/part', parts exactly as the computer has them. cleanPath reads one from the URL and
//     refuses '.', '..', a relative path and anything over 4,096 bytes; it never trims or rewrites a name.
//   - blockedPath says why a folder cannot be opened yet, or null. How deep it lies is no
//     reason: every read and change takes the whole path (core's `*parts`), at any depth. 'name': a part with a
//     control character or over 256 characters, or a first part that begins with '\'. '%' and any other '\' are fine. 'alias': the files program reads some first parts as its own commands.
//     A name holding U+FFFD was made lossy by the files program: opening it would ask for another name. Core could send
//     'name' and 'alias' today; the Hub does not yet. 'long' is a path over MAX_PATH_BYTES (Linux PATH_MAX), which no
//     computer can name: it stays.
//   - The PC mount lines (pc/PcPanel.tsx) name a folder under ~/hoody/ and one folder of the computer. mountFolderName
//     keeps a computer name or path leaf as is unless it could leave ~/hoody/ ('.', '..', a '/' or '\'): then the
//     handle's id tail stands in (a dot-folder such as .config keeps its name: it stays inside ~/hoody/). mountPathOk says whether a path may be a folder-only mount
//     line: one blockedPath lets through, with no ' (the lines are POSIX-quoted, and pasted into PowerShell a '\''
//     would end the quoted path), no '%' or '\' (the mount line was never tried with one) and no control character.
//   - listingOf reads GET /api/v1/files/<folder> ({entries: [{name, is_dir, size, modified, type?, mode?}]}; type and
//     mode only for Open with: what the entry is and its execute bit, apps execHint); rootListingOf reads
//     the top folder from listRootDirectory, GET /?json (a DirectoryListing: {paths: [{name, path_type, mtime, size}]},
//     mtime in milliseconds, a folder's size its item count; a link to a folder opens, as the REST listing describes a
//     link by what it points at). In a folder listing one unreadable entry makes the whole answer unreadable (null),
//     as does a body without its list: never a shorter list, never a false empty folder. folderOf adds the folder
//     listing's `skipped` list (the entries the program could not read, files openapi FileListing): they count as
//     hidden, and the listing is whole only when it is empty; no list or a malformed one is no listing (null, no older
//     shape). nameIn says what a listing shows under a name: the entry, 'absent' only on a whole listing, else
//     'unknown': a name missing from a listing that leaves entries out is never proved gone. The top
//     folder is never whole: GET /?json drops an entry it cannot read without a word. The top folder instead leaves
//     out an item it cannot show (a path_type beyond the four documented ones, a name it cannot use) and counts it,
//     so the folder still shows with a note saying how many are left out; no paths list stays null.
//   - problemOf: why a folder read failed. 401 always means the proxy kept the Hub out; 403 means that too when the
//     computer's access rules are known to be set, the files program refusing the folder when they are known to be
//     open, and a refusal with no cause named ('denied') when the computer list could not say. Core's 'too_large' (an answer over the route's
//     byte bound) is too many entries. An answer that is no listing (not JSON, broken
//     JSON, no entries, an unreadable entry) is unreadable; a read nothing answered (core reachOf 'unreachable') is
//     unreachable; anything else (a 5xx, an abort, a cause not known) is failed, never "the computer didn't answer"
//     All three retry with a read only.
//   - The URL: pane A is `a` (a computer handle) and `ap` (its path), pane B `b` and `bp`. The computer page's link
//     (?computer=&path=) replaces pane A whole. Each pane's table keeps
//     its own view keys under its letter (aq, asort, apage, asel, akind). Moving a pane drops its own view keys but
//     its sort, and never touches the other pane.
import { computerByHandle, computerHandle, computersByHandle, computerSel, namesOneComputer, reachOf, type SourceError } from '@core';
import { execHint } from '../apps/links';

/** The longest path the Hub sends. */
export const MAX_PATH_BYTES = 4096;
/** First parts the files program takes as its own commands on GET. */
export const ALIAS_FIRST: ReadonlySet<string> = new Set(['stat', 'grep', 'glob', 'realpath', 'append', 'move', 'copy', 'chmod', 'chown', 'health']);

export type Blocked = 'name' | 'alias' | 'lossy' | 'long';
export type Problem = 'access' | 'denied' | 'refused' | 'gone' | 'tooBig' | 'unreadable' | 'unreachable' | 'failed';
/** A computer's proxy access rules as the computer list says: set, open (none), or not known. */
export type Rules = 'set' | 'open' | 'unknown';
export type PaneKey = 'a' | 'b';

export interface Entry {
  name: string;
  dir: boolean;
  /** Bytes, for files only. */
  size: number | null;
  /** Milliseconds since the epoch, when the program said. */
  modified: number | null;
  /** The program turned this name lossy (U+FFFD): its actions are off. */
  lossy: boolean;
  /** What the listing says it is (Open with): absent when the listing did not say. */
  type?: EntryType;
  /** A regular file's execute bit, a hint only (the exec decides); null when the listing gave no mode. */
  exec?: boolean | null;
  /** How many versions of it the program's journal holds; absent when none. */
  versions?: number;
}
export type EntryType = 'file' | 'dir' | 'symlink' | 'other';
const typeOf = (v: unknown): EntryType | undefined => (v === 'file' || v === 'dir' || v === 'symlink' ? v : typeof v === 'string' ? 'other' : undefined);

const LOSSY = '�';
// What the Hub refuses in one name: '%' and '\' are characters like any other, sent encoded (core/files-path.ts).
const BAD_PART = /[/\u0000-\u001f\u007f]/;
const enc = new TextEncoder();

export function partsOf(path: string): string[] {
  return path.split('/').filter(Boolean);
}

export function joinPath(dir: string, name: string): string {
  return dir === '/' ? `/${name}` : `${dir}/${name}`;
}

export function parentOf(path: string): string {
  const p = partsOf(path);
  return p.length <= 1 ? '/' : '/' + p.slice(0, -1).join('/');
}

/** A path from the URL ('/' when absent), or null when it is not one the Hub sends. */
export function cleanPath(raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === '') return '/';
  if (typeof raw !== 'string' || raw.charAt(0) !== '/') return null;
  const parts = partsOf(raw);
  if (parts.some((p) => p === '.' || p === '..')) return null;
  // Counted as core counts it (parts joined by '/', no leading slash: files-path.ts), as blockedPath does.
  return enc.encode(parts.join('/')).length > MAX_PATH_BYTES ? null : '/' + parts.join('/');
}

/** One part core can send as a path param today. */
export function partOk(s: string): boolean {
  return !!s && s !== '.' && s !== '..' && s.length <= 256 && !BAD_PART.test(s);
}

/** Why the folder at `path` cannot be opened yet, or null (see the contract). */
export function blockedPath(path: string): Blocked | null {
  const parts = partsOf(path);
  if (parts.some((p) => p.includes(LOSSY))) return 'lossy';
  // The files program reads a path that begins with '\' as an absolute one and refuses it (core 'leading_backslash').
  if (parts.some((p) => !partOk(p)) || parts[0]?.startsWith('\\')) return 'name';
  // Over Linux PATH_MAX the computer can never name it: core's `*parts` refuses it unsent (ROUTE_PARAMS, core
  // files-path.ts), and the Hub says why up front instead (parts joined by '/', as core counts them).
  if (enc.encode(parts.join('/')).length > MAX_PATH_BYTES) return 'long';
  if (parts.length && ALIAS_FIRST.has(parts[0]!)) return 'alias';
  return null;
}

/** Whether `path` may be the folder of a folder-only PC mount line (see the contract). */
export function mountPathOk(path: string): boolean {
  return blockedPath(path) === null && !/['%\\\u0000-\u001f\u007f]/.test(path);
}

/** The PC folder under ~/hoody/ for a computer name or path leaf: `name` as is, or `fallback` (the handle's id tail)
 *  when it could leave ~/hoody/ (see the contract). Spaces, a leading '.' and every other character stay. */
export function mountFolderName(name: string, fallback: string): string {
  return !name || name === '.' || name === '..' || /[/\\]/.test(name) ? fallback : name;
}

export interface Crumb { name: string; path: string }
export function crumbsOf(path: string): Crumb[] {
  const parts = partsOf(path);
  return [{ name: '/', path: '/' }, ...parts.map((name, i) => ({ name, path: '/' + parts.slice(0, i + 1).join('/') }))];
}

/** A name as text: control characters written as \xNN, never raw. */
export function displayName(name: string): string {
  return name.replace(/[\u0000-\u001f\u007f-\u009f]/g, (c) => '\\x' + c.charCodeAt(0).toString(16).padStart(2, '0'));
}

const obj = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);
const count = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

/** The entries of a listing, or null when the body is not one or any entry in it cannot be read: a listing is shown
 *  whole or not at all, never shorter than the answer (and so never a false empty folder). */
export function listingOf(raw: unknown): Entry[] | null {
  const d = obj(raw);
  if (!d || !Array.isArray(d.entries)) return null;
  const out: Entry[] = [];
  for (const e of d.entries) {
    const x = obj(e);
    if (!x || typeof x.name !== 'string' || !x.name || x.name.includes('/') || typeof x.is_dir !== 'boolean') return null;
    const secs = count(x.modified);
    const type = typeOf(x.type);
    const exec = execHint(x.type, x.mode);
    const versions = x.is_dir ? null : count(x.revisions);
    out.push({ name: x.name, dir: x.is_dir, size: x.is_dir ? null : count(x.size), modified: secs === null ? null : secs * 1000, lossy: x.name.includes(LOSSY), ...(versions ? { versions } : {}), ...(type ? { type } : {}), ...(exec !== null ? { exec } : {}) });
  }
  return out;
}

/** A folder's rows; hidden: how many items it holds that the Hub cannot show; whole: the listing names every item in
 *  the folder, so a name missing from it is absent (never the top folder's). */
export interface Folder { entries: Entry[]; hidden: number; whole: boolean }
/** A folder read now for Check again (data.ts freshListing): its rows, and whether the listing is whole. */
export interface FreshFolder { readonly entries: readonly Entry[]; readonly whole: boolean }

/** GET /api/v1/files/<folder> (no ?q, no ?backend): its rows, and its `skipped` list as hidden. null when it is no
 *  listing (listingOf), or its `skipped` list is missing or not a list of {name, reason}. */
export function folderOf(raw: unknown): Folder | null {
  const entries = listingOf(raw);
  const skipped = obj(raw)?.skipped;
  if (!entries || !Array.isArray(skipped)) return null;
  for (const s of skipped) { const x = obj(s); if (!x || typeof x.name !== 'string' || typeof x.reason !== 'string') return null; }
  return { entries, hidden: skipped.length, whole: skipped.length === 0 };
}

/** What a listing shows under `name`: the entry; 'absent' only when the listing is whole; otherwise 'unknown'. */
export function nameIn(l: { readonly entries: readonly Entry[]; readonly whole?: boolean }, name: string): Entry | 'absent' | 'unknown' {
  return l.entries.find((x) => x.name === name) ?? (l.whole === true ? 'absent' : 'unknown');
}
// A Set, never an object lookup: '__proto__' or 'toString' must not read as a known kind.
const DIR_TYPES: ReadonlySet<unknown> = new Set(['Dir', 'SymlinkDir']);
const FILE_TYPES: ReadonlySet<unknown> = new Set(['File', 'SymlinkFile']);
export function rootListingOf(raw: unknown): Folder | null {
  const d = obj(raw);
  if (!d || !Array.isArray(d.paths)) return null;
  const entries: Entry[] = [];
  let hidden = 0;
  for (const e of d.paths) {
    const x = obj(e);
    const dir = x && DIR_TYPES.has(x.path_type);
    if (!x || !(dir || FILE_TYPES.has(x.path_type)) || typeof x.name !== 'string' || !x.name || x.name.includes('/')) { hidden += 1; continue; }
    // Its kind, for Open with: a file, a folder, or a link to a file (SQLite Studio and Run take regular files only). A
    // link to a folder keeps no kind: it opens as a folder, and Open terminal here works in it as before.
    const type: EntryType | null = x.path_type === 'File' ? 'file' : x.path_type === 'Dir' ? 'dir' : x.path_type === 'SymlinkFile' ? 'symlink' : null;
    entries.push({ name: x.name, dir: !!dir, size: dir ? null : count(x.size), modified: count(x.mtime), lossy: x.name.includes(LOSSY), ...(type ? { type } : {}) });
  }
  return { entries, hidden, whole: false };
}

/** An entry whose name the Hub can pass back exactly (actions on). */
export function entryOk(e: Entry): boolean {
  return !e.lossy;
}

/** Why a folder read failed (see the contract). */
export function problemOf(err: unknown, rules: Rules): Problem {
  const e = (err ?? {}) as Partial<Pick<SourceError, 'kind' | 'status' | 'code'>>;
  const st = typeof e.status === 'number' ? e.status : null;
  if (st === 401 || e.code === 'COMPUTER_LOGIN') return 'access';
  // Only rules known to be set explain a 403; with rules not known the cause is not said.
  if (st === 403) return rules === 'set' ? 'access' : rules === 'unknown' ? 'denied' : 'refused';
  if (st === 404) return 'gone';
  // Core names an answer over the route's byte bound 'too_large' (its status stays 2xx).
  if (e.code === 'too_large') return 'tooBig';
  // An answer came but is no listing: not JSON, broken JSON (2xx with core's code), or the page's select refused it
  // (core: 'server' with no status).
  if (e.kind === 'server' && (st === null || (st >= 200 && st < 300))) return 'unreadable';
  return reachOf(err) === 'unreachable' ? 'unreachable' : 'failed';
}

const SHUT: ReadonlySet<Problem> = new Set(['access', 'denied', 'refused', 'gone']);
/** What a folder's read may still show beside the open one (the columns, the tree). Once the folder itself is closed to this person, or
 *  gone, nothing of an earlier answer; one that only got no answer this time keeps what was read. `failed`: there is nothing to show. */
export function stillShown(q: { readonly data?: { readonly entries: readonly Entry[] } | undefined; readonly isError: boolean; readonly error: unknown } | undefined, rules: Rules): { entries: readonly Entry[] | undefined; failed: boolean } {
  const entries = q?.isError && SHUT.has(problemOf(q.error, rules)) ? undefined : q?.data?.entries;
  return { entries, failed: q?.isError === true && entries === undefined };
}

// ── The URL ───────────────────────────────────────────────────────────────────────────

/** `idBad`: the address names an id (acid/bcid) that is no id: the pane still browses by its handle, but proves no computer
 *  for a link's ask. `home`: the address names no folder yet, only that Files finds one (HOME_PATH), or `itself` the home
 *  folder (HOME_ITSELF); `path` is the top folder until the pane has read which one that is (homeFolder.ts) and put it in the
 *  address. */
export interface PaneUrl { handle: string | undefined; path: string | null; id?: string; idBad?: true; home?: true | 'itself' }
/** The folder of a pane that was given a computer and no folder: the one the person last opened there, else its home folder.
 *  In the address only until it is known. An address with no folder at all stays the top folder, as every address made before
 *  this did. */
export const HOME_PATH = '~';
/** The home folder asked for by name, wherever the person was last. In the address only until it is known. */
export const HOME_ITSELF = '~/';
const PATH_KEY: Record<PaneKey, string> = { a: 'ap', b: 'bp' };
/** The view keys each pane's table keeps (kit useDataView with param = the pane letter), sort aside. */
const VIEW_KEYS = ['q', 'page', 'sel', 'kind'] as const;

export function panesOf(search: Readonly<Record<string, string>>): Record<PaneKey, PaneUrl> {
  const one = (k: PaneKey): PaneUrl => {
    const raw = search[ID_KEY[k]];
    const id = idOk(raw) ? raw : undefined;
    const path = search[PATH_KEY[k]];
    const home = path === HOME_PATH ? true : path === HOME_ITSELF ? 'itself' : null;
    return { handle: search[k] || undefined, path: home ? '/' : cleanPath(path), ...(home ? { home } : {}), ...(id ? { id } : raw !== undefined ? { idBad: true as const } : {}) };
  };
  return { a: one('a'), b: one('b') };
}

const href = (q: Record<string, string>): string => {
  const s = new URLSearchParams(q).toString();
  return '/files' + (s ? '?' + s : '');
};

/** What a link asks a pane to do once on arrival (`aopen` / `bopen`): Preview its open row (a file), or the Open with
 *  drawer's Open terminal here for its folder, which the person still confirms. Read once, then dropped (ReadActions). */
export type PaneOpen = 'preview' | 'here';
export const OPEN_KEY: Record<PaneKey, string> = { a: 'aopen', b: 'bopen' };
const AT_LINE = /^preview:([1-9]\d{0,6})$/;
export const paneOpenOf = (v: string | undefined): PaneOpen | null => (v === 'here' ? v : v === 'preview' || AT_LINE.test(v ?? '') ? 'preview' : null);
/** The line a preview was asked at (`aopen=preview:42`, from a link's `line=42`): it goes with the ask, so it is dropped with it. */
export const openLineOf = (v: string | undefined): number | undefined => { const m = AT_LINE.exec(v ?? ''); return m ? Number(m[1]) : undefined; };
/** A pane's exact computer (`acid` / `bcid`): a link that knows the computer's id (a chat's path link: the chat's bound
 *  computer) names it, and the pane resolves that id alone, never another computer with the same handle. It stays while
 *  the pane stays on that handle and goes with any move to another computer. */
export const ID_KEY: Record<PaneKey, string> = { a: 'acid', b: 'bcid' };
const idOk = (v: string | null | undefined): v is string => !!v && /^[A-Za-z0-9_-]{1,64}$/.test(v);
/** One entry name of a folder (never a path, `.` or `..`), as a link may name the row to open. */
const nameOk = (v: string | undefined): v is string => !!v && v !== '.' && v !== '..' && !v.includes('/') && !v.includes('\0');

/** `/files?computer=<handle>&path=<path>` (the computer page's link, and a chat's path link: `select=<name>` opens that
 *  row, `open=preview|here` asks the pane once, see PaneOpen; `line=42` with a preview starts it there) as pane A, or null when there is nothing to move. A link that
 *  names the computer alone opens the folder the person last opened there, else its home folder; `path=/` is the top folder,
 *  and so is a row or an ask with no path. */
export function startHref(search: Readonly<Record<string, string>>): string | null {
  const c = search.computer;
  if (!c) return null;
  // Pane A is replaced whole: its old computer, folder, view keys and ask go; pane B and the sort stay.
  const drop = new Set<string>(['computer', 'path', 'select', 'open', 'line', 'cid', 'win', 'a', PATH_KEY.a, OPEN_KEY.a, ID_KEY.a, ...VIEW_KEYS.map((k) => 'a' + k)]);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(search)) if (!drop.has(k)) out[k] = v;
  out.a = c;
  if (search.path && search.path !== '/') out.ap = search.path;
  else if (!search.path && search.select === undefined && search.open === undefined) out.ap = HOME_PATH;
  if (idOk(search.cid)) out[ID_KEY.a] = search.cid;
  // A link that names an id the page can't read keeps no ask: its handle alone never stands in for the computer it meant.
  else if (search.cid !== undefined) return href(out);
  const sel = nameOk(search.select) ? search.select : null;
  if (sel) out.asel = sel;
  const ask = paneOpenOf(search.open);
  // Preview needs the row it opens; a folder's terminal needs none.
  if (ask === 'here') out[OPEN_KEY.a] = ask;
  else if (ask === 'preview' && sel) out[OPEN_KEY.a] = openLineOf(`preview:${search.line ?? ''}`) ? `preview:${search.line}` : ask;
  return href(out);
}

/** The URL with one pane moved to another computer or folder. `id`: undefined for a move inside the pane (its id
 *  stays while the handle does), an id to name that computer exactly, null to name the computer by handle alone. */
export function paneHref(search: Readonly<Record<string, string>>, pane: PaneKey, to: { handle?: string; path: string; id?: string | null }): string {
  const out: Record<string, string> = {};
  const handle = to.handle ?? search[pane];
  // The exact id stays only while the pane stays on the same handle and the move names no computer (a folder move); a
  // move that names one (paneTarget: by id for a handle two computers share, else null) replaces or drops it.
  const keepId = to.id === undefined && handle === search[pane];
  const drop = new Set<string>([pane, PATH_KEY[pane], OPEN_KEY[pane], 'win', ...(keepId ? [] : [ID_KEY[pane]]), ...VIEW_KEYS.map((k) => pane + k)]);
  let placed = false;
  const place = () => {
    if (placed) return;
    placed = true;
    if (handle) out[pane] = handle;
    if (to.path !== '/') out[PATH_KEY[pane]] = to.path;
    if (handle && idOk(to.id)) out[ID_KEY[pane]] = to.id;
  };
  for (const [k, v] of Object.entries(search)) {
    if (k === pane) { place(); continue; }
    if (drop.has(k)) continue;
    out[k] = v;
  }
  place();
  return href(out);
}

/** The address `to`, with the window `search` asks for, where the page itself moves on to the folder it opens with. A window
 *  about a pane's own folder or file (files-a-..., files-b-...) is not kept: it was asked for another folder. */
export function keepWindow(search: Readonly<Record<string, string>>, to: string): string {
  const { win } = search;
  return win && !/^files-[ab]-/.test(win) ? `${to}${to.includes('?') ? '&' : '?'}${new URLSearchParams({ win }).toString()}` : to;
}

/** A computer by its handle (name.last4), never by a bare id, and only while no other listed computer has the same
 *  handle (say a computer recreated under the same name): a handle two computers share names neither, so nothing opens,
 *  reads or changes the wrong one. The page then asks which one, and the pick carries its id (paneTarget). */
export function findByHandle<T extends { id: string; name: string }>(list: readonly T[], handle: string | undefined): T | undefined {
  return computerByHandle(list, handle);
}

/** Whether exactly one listed computer has this handle. */
export function handleUnique(list: readonly { id: string; name: string }[], handle: string | undefined): boolean {
  return computersByHandle(list, handle).length === 1;
}

/** Whether more than one listed computer has this handle: the pane says so and asks which one. */
export function handleShared(list: readonly { id: string; name: string }[], handle: string | undefined): boolean {
  return computersByHandle(list, handle).length > 1;
}

/** The listed computer a pane's address names: the one with its id when it carries one (never another computer with the
 *  same handle), else the only one with its handle. */
export function paneComputer<T extends { id: string; name: string }>(list: readonly T[], url: PaneUrl): T | undefined {
  return url.id ? list.find((x) => x.id === url.id) : findByHandle(list, url.handle);
}

/** paneComputer for a list that comes in pages: every part of the page that shows or acts on "the pane's computer" asks here, so
 *  they agree. An older link's one match (a name and four characters) counts only once the list was read to its end, and while no
 *  computer on an unreadable page matches too: a computer not read yet may be the one meant. */
export function paneNamed<T extends { id: string; name: string }>(list: PagedList<T>, url: PaneUrl): T | undefined {
  const one = paneComputer(list.rows ?? [], url);
  if (!one || url.id || namesOneComputer(url.handle ?? '')) return one;
  if (!readToEnd(list)) return undefined;
  return computersByHandle(list.doubtful ?? [], url.handle).some((c) => c.id !== one.id) ? undefined : one;
}
interface PagedList<T> { readonly rows: readonly T[] | null; readonly complete: boolean; readonly unproven: boolean; readonly ended?: boolean; readonly doubtful?: readonly T[] }
const readToEnd = (list: PagedList<unknown>): boolean => list.complete || list.unproven || list.ended === true;

/** paneTarget for a computer given to a pane (the picker, the top bar's): while the list was not read to its end its handle alone would
 *  open nothing (paneNamed), so the address names that one computer for certain (core computerSel). */
export function paneGiven<T extends { id: string; name: string }>(list: PagedList<T>, c: T, path: string): { handle: string; path: string; id: string | null } {
  return readToEnd(list) ? paneTarget(list.rows ?? [], c, path) : { handle: computerSel(c), path, id: null };
}

/** Where a pane goes to show computer `c`: its handle, and its id too when another listed computer shares that handle.
 *  A computer named exactly by its handle alone carries `id: null`, so an id the pane held for another computer of the
 *  same handle (a pin to a computer since gone) is dropped, never kept for the one picked now (paneHref). */
export function paneTarget(list: readonly { id: string; name: string }[], c: { id: string; name: string }, path: string): { handle: string; path: string; id: string | null } {
  const handle = computerHandle(c);
  return { handle, path, id: handleShared(list, handle) ? c.id : null };
}

