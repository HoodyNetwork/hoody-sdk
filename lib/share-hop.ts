/**
 * The local hop of `hoody share`: a small
 * HTTP proxy on 127.0.0.1 between the tunnel and `rclone serve webdav`.
 *
 *   - It rewrites WebDAV `Destination` to its path and query. The tunnel
 *     delivers with `Host: 127.0.0.1:<port>`, while `MOVE` and `COPY` carry
 *     `Destination: https://<public host>/…`; x/net/webdav answers 502 when
 *     the two hosts differ, so renames would fail. A path resolves against
 *     the request's own Host.
 *   - With `root` (the shared folder) an upload replaces a file only once it
 *     has arrived whole (`putWhole`).
 *   - With `deletes` as well, a DELETE waits until the computer has nothing
 *     left to send (`share-deletes.ts`). Without, it is forwarded.
 *   - A folder's listing is passed on only when it is whole.
 *   - While the shared folder itself is gone (renamed, or its disk unplugged)
 *     every request is answered 503. rclone would show an empty folder, and
 *     the next upload would make a new one under the old name.
 *   - Everything else is forwarded as it came: method, target, header names,
 *     case, order and values, and the bodies, streamed both ways and never
 *     buffered. Only the connection's own headers (`Connection` and what it
 *     names, `Keep-Alive`, `Proxy-Connection`, `Upgrade`) are left to each hop.
 *   - It counts requests in flight and when the last one arrived or ended;
 *     stop uses both to keep serving while the computer is still sending.
 *
 * It never logs: headers carry the share's credentials, bodies carry files.
 */

import { randomBytes } from 'node:crypto';
import { constants, promises as fs, type Stats } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { nameForPerson, pathKey, WaitingDeletes, type Arrival, type DeleteOutcome, type WaitingDelete, type WaitingDeletesOptions } from './share-deletes.js';

export interface ShareHop {
  /** The port the tunnel forwards to. */
  readonly port: number;
  /** Requests whose response has not ended yet. */
  inFlight(): number;
  /** When the last request arrived or ended (`now()` clock); 0 before the first. */
  lastRequestAt(): number;
  /** The line for a stop while deletions wait for files still arriving; null when there is nothing to tell. */
  deletesText(): string | null;
  /** The computer has confirmed that it holds nothing more: carry out the deletions that wait. */
  finishDeletes(): Promise<void>;
  /** Deletions that still wait are told, and not carried out. */
  close(): Promise<void>;
}

/** How deletions that wait learn when they may be carried out, and where they are told. */
export type ShareHopDeletes = Pick<WaitingDeletesOptions, 'dirty' | 'open' | 'kept' | 'say' | 'everyMs'>;

export interface ShareHopOptions {
  host?: string;
  now?: () => number;
  /** The folder the WebDAV server serves. Without it every request is only forwarded. */
  root?: string;
  /** Only with `root`, and not for a read-only share: there rclone refuses a DELETE itself. */
  deletes?: ShareHopDeletes;
  /** What a person should know. */
  say?: (level: 'info' | 'warn', message: string) => void;
}

/**
 * `Destination` as the upstream must see it: an absolute URL becomes its path
 * and query, byte for byte (no decoding or re-encoding, dot segments kept; a
 * fragment is dropped). A value that is already a path, or anything that is
 * not an absolute URL, is left as it is.
 */
export function rewriteDestination(value: string): string {
  const m = /^[A-Za-z][A-Za-z0-9+.-]*:\/\/[^/?#]*/.exec(value);
  if (!m) return value;
  const rest = value.slice(m[0].length).split('#', 1)[0]!;
  return rest.startsWith('/') ? rest : `/${rest}`;
}

const CONNECTION_HEADERS = new Set(['connection', 'keep-alive', 'proxy-connection', 'upgrade']);

/** `raw` (as `rawHeaders` holds it) without the connection's own headers; `Destination` rewritten if asked. */
export function forwardHeaders(raw: readonly string[], opts: { rewriteDestination: boolean }): string[] {
  const drop = new Set(CONNECTION_HEADERS);
  for (let i = 0; i + 1 < raw.length; i += 2) {
    if (raw[i]!.toLowerCase() !== 'connection') continue;
    for (const token of raw[i + 1]!.split(',')) {
      const t = token.trim().toLowerCase();
      if (t) drop.add(t);
    }
  }
  const out: string[] = [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const name = raw[i]!;
    const lower = name.toLowerCase();
    if (drop.has(lower)) continue;
    const value = raw[i + 1]!;
    out.push(name, opts.rewriteDestination && lower === 'destination' ? rewriteDestination(value) : value);
  }
  return out;
}

/** `headers` (name, value, …) without the names in `names` (lower case). */
function withoutHeaders(headers: readonly string[], names: readonly string[]): string[] {
  return headers.filter((_, i) => !names.includes(headers[i - (i % 2)]!.toLowerCase()));
}

// ─── An upload replaces the target only when it is whole ─────────────────

/** 16 hex digits after the prefix, then `-` and the target's own name where rclone may spell that differently. */
const TMP_NAME = /^\.hoody-tmp-[0-9a-f]{16}(?:-|$)/;
/** The end of a response's `href` that names such a file. */
const TMP_HREF = /\/\.hoody-tmp-[0-9a-f]{16}(?:-[^/<]*)?<\/(?:[\w-]+:)?href>/;
/** A temporary file nobody has written to for this long belongs to no running upload. */
const LEFTOVER_MS = 60_000;

// Paths are kept as byte strings (one character for each byte), because a name on a Linux disk need not be UTF-8.
const toDisk = (bytes: string): Buffer => Buffer.from(bytes, 'latin1');
const fromDisk = (b: Buffer): string => b.toString('latin1');
const join = (dir: string, name: string): string => (dir.endsWith(sep) ? dir + name : dir + sep + name);

/** A request target's path, percent-decoded to a byte string. */
function decodedPath(target: string): string {
  return target.split('?', 1)[0]!.replace(/%([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
}

async function orNull<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch {
    return null;
  }
}

async function namesIn(dir: string): Promise<string[]> {
  return ((await orNull(fs.readdir(toDisk(dir), { encoding: 'buffer' }))) ?? []).map(fromDisk);
}

interface PutTarget {
  /** The folder's parts below the root, and the file's name, as the request spells them. */
  folder: string[];
  name: string;
  /** The temporary name (without the target's own name), and the request target to upload it to. */
  tmp: string;
  url: string;
  /** The temporary name also carries the target's own, so the disk shows how rclone spells that. */
  carriesName: boolean;
}

/** Where a PUT of `target` goes instead; null for a path that names no file. */
function putTarget(target: string): PutTarget | null {
  const [path = '', ...query] = target.split('?');
  const m = /^(\/(?:.*(?:\/|%2F))?)([^/]+)$/i.exec(path);
  if (!m) return null;
  const parts = decodedPath(path).split('/').filter(Boolean);
  const name = parts.pop();
  if (name === undefined || [name, ...parts].some((p) => p === '.' || p === '..')) return null;
  const tmp = `.hoody-tmp-${randomBytes(8).toString('hex')}`;
  // rclone replaces some characters on the disk, which ones depends on the system (on Windows `:` or a last dot, for
  // one). Its own spelling is then read from the temporary file. Too long for that: taken as spelled.
  const replaced = /["*:<>?\\|]|[ .]$/.test(name);
  const carriesName = (replaced || /[^ -~]/.test(name)) && tmp.length + 1 + name.length <= 255;
  if (replaced && !carriesName && sep !== '/') return null;
  const url = `${m[1]}${tmp}${carriesName ? `-${m[2]}` : ''}${query.length ? `?${query.join('?')}` : ''}`;
  return { folder: parts, name, tmp, url, carriesName };
}

/** The temporary file as rclone wrote it: finding it proves that its folder is the right one. */
async function findTmp(dir: string, t: PutTarget, depth = 0): Promise<{ dir: string; entry: string } | null> {
  const part = t.folder[depth];
  if (part === undefined) {
    const spelled = t.carriesName ? `${t.tmp}-${t.name}` : t.tmp;
    if (await orNull(fs.lstat(toDisk(join(dir, spelled))))) return { dir, entry: spelled };
    const entry = (await namesIn(dir)).find((n) => n.startsWith(t.tmp));
    return entry === undefined ? null : { dir, entry };
  }
  // On Windows `\` and `:` in a part are no part of a name, rclone has replaced them.
  const plain = sep === '/' || !/[\\:]/.test(part);
  if (plain && (await orNull(fs.stat(toDisk(join(dir, part)))))?.isDirectory()) return findTmp(join(dir, part), t, depth + 1);
  for (const n of await namesIn(dir)) {
    if (!/[^ -~]/.test(n) || !(await orNull(fs.lstat(toDisk(join(dir, n)))))?.isDirectory()) continue;
    const found = await findTmp(join(dir, n), t, depth + 1);
    if (found) return found;
  }
  return null;
}

const splitPath = (path: string): { dir: string; name: string } => {
  const at = path.lastIndexOf(sep);
  return { dir: path.slice(0, at), name: path.slice(at + 1) };
};

/** Both paths lead to the same thing on the disk. */
async function isSame(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([a, b].map((p) => orNull(fs.lstat(toDisk(p), { bigint: true }))));
  return !!x && !!y && x.dev === y.dev && x.ino === y.ino;
}

/**
 * How the disk spells `path`, when it finds something there only because it ignores upper and lower case; else null.
 * Accents stored the other way do not count: rclone finds those itself.
 */
async function otherCase(path: string): Promise<string | null> {
  const { dir, name } = splitPath(path);
  // One look decides for most disks: with the case of every letter turned round it is still the same thing.
  const turned = name.replace(/[A-Za-z]/g, (c) => (c < 'a' ? c.toLowerCase() : c.toUpperCase()));
  if (turned === name ? !/[^ -~]/.test(name) : !(await isSame(path, join(dir, turned)))) return null;
  const names = await namesIn(dir);
  if (names.includes(name)) return null;
  const nfc = (n: string): string => toDisk(n).toString('utf8').normalize('NFC');
  for (const n of names) {
    if (nfc(n) !== nfc(name) && nfc(n).toLowerCase() === nfc(name).toLowerCase() && (await isSame(path, join(dir, n)))) return join(dir, n);
  }
  return null;
}

/** Rename `from` to `to`, which this disk takes for the same name. */
async function respell(from: string, to: string): Promise<void> {
  await fs.rename(toDisk(from), toDisk(to));
  const { dir, name } = splitPath(to);
  if ((await namesIn(dir)).includes(name)) return;
  // Linux does nothing when both names are one file, so by way of a third name.
  const between = `${to}.${randomBytes(4).toString('hex')}`;
  await fs.rename(toDisk(from), toDisk(between));
  try {
    await fs.rename(toDisk(between), toDisk(to));
  } catch (err) {
    await fs.rename(toDisk(between), toDisk(from));
    throw err;
  }
}

/** The file on the disk that `name` in `dir` stands for (a link's target; the disk's own spelling), and its state. */
async function resolveTarget(dir: string, name: string): Promise<{ path: string; st: Stats | null }> {
  let path = join(dir, name);
  let st = await orNull(fs.stat(toDisk(path)));
  if (st) return { path: fromDisk(await fs.realpath(toDisk(path), { encoding: 'buffer' })), st };
  const link = await orNull(fs.readlink(toDisk(path), { encoding: 'buffer' }));
  if (link) {
    // A link to a file that is not there yet: writing through it makes that file.
    const to = fromDisk(link);
    return { path: to.startsWith('/') || /^[A-Za-z]:/.test(to) || to.startsWith('\\') ? to : join(dir, to), st: null };
  }
  if (/[^ -~]/.test(name)) {
    // The same name with its accents stored the other way.
    const nfc = (n: string): string => toDisk(n).toString('utf8').normalize('NFC');
    const same = (await namesIn(dir)).filter((n) => nfc(n) === nfc(name));
    if (same.length === 1) {
      path = join(dir, same[0]!);
      st = await orNull(fs.stat(toDisk(path)));
    }
  }
  return { path, st };
}

/** Why an upload that arrived whole was not put in place; `status` is the answer. */
class NotPlaced extends Error {
  constructor(readonly status: number) {
    super(`not placed (${status})`);
  }
}

/**
 * Put the whole temporary file `tmp` over the target with one rename, so the
 * target is the old file or the new one at every moment. Not with WebDAV
 * `MOVE`, which deletes the target first (x/net/webdav `moveFiles`). As
 * writing into the file did, it keeps the target's permission bits, goes
 * through a link, and leaves a write-protected file alone. When the computer
 * has deleted that one (`deleted`) and the deletion still waits, it is a new
 * file, and takes over nothing.
 */
async function placeWhole(dir: string, name: string, tmp: string, mtime: string | undefined, deleted: boolean): Promise<void> {
  const { path, st } = await resolveTarget(dir, name);
  if (st) {
    if (!st.isFile()) throw new NotPlaced(405);
    if (!deleted) {
      await fs.access(toDisk(path), constants.W_OK).catch(() => {
        throw new NotPlaced(403);
      });
      const own = await fs.stat(toDisk(tmp));
      if (own.uid !== st.uid || own.gid !== st.gid) await orNull(fs.chown(toDisk(tmp), st.uid, st.gid));
      await fs.chmod(toDisk(tmp), st.mode & 0o777);
    }
  }
  // Set here too: an rclone before `X-OC-Mtime` leaves the time of the upload.
  if (mtime !== undefined && /^\d{1,12}$/.test(mtime)) await fs.utimes(toDisk(tmp), Number(mtime), Number(mtime));
  try {
    await fs.rename(toDisk(tmp), toDisk(path));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EXDEV') throw err;
    // Through a link to another disk: whole beside the target first, then the same rename.
    const beside = join(path.slice(0, path.lastIndexOf(sep)), `.hoody-tmp-${randomBytes(8).toString('hex')}`);
    try {
      const own = await fs.stat(toDisk(tmp));
      await fs.copyFile(toDisk(tmp), toDisk(beside));
      await fs.chmod(toDisk(beside), own.mode & 0o777);
      await fs.utimes(toDisk(beside), own.atime, own.mtime);
      await fs.rename(toDisk(beside), toDisk(path));
    } finally {
      await orNull(fs.unlink(toDisk(beside)));
    }
    await orNull(fs.unlink(toDisk(tmp)));
  }
}

/**
 * Remove temporary files an earlier run left behind (it ended in the middle
 * of an upload). Reads the whole folder tree once, one folder at a time; links
 * and other disks are not followed. A file written to within the last minute
 * may be another share's upload, so it is looked at again after that.
 */
async function removeLeftovers(root: string, signal: AbortSignal): Promise<void> {
  const remove = async (path: string): Promise<void> => {
    const st = await fs.lstat(toDisk(path));
    if (!st.isFile()) return;
    const wait = st.mtimeMs + LEFTOVER_MS - Date.now();
    if (wait > 0) {
      await delay(wait, undefined, { signal, ref: false });
      if ((await fs.lstat(toDisk(path))).mtimeMs !== st.mtimeMs) return;
    }
    await fs.unlink(toDisk(path));
  };
  const disk = (await orNull(fs.stat(toDisk(root))))?.dev;
  const folders = [root];
  for (let dir = folders.pop(); dir !== undefined && !signal.aborted; dir = folders.pop()) {
    if ((await orNull(fs.lstat(toDisk(dir))))?.dev !== disk) continue;
    for (const e of (await orNull(fs.readdir(toDisk(dir), { encoding: 'buffer', withFileTypes: true }))) ?? []) {
      const name = fromDisk(e.name);
      if (e.isDirectory()) folders.push(join(dir, name));
      else if (TMP_NAME.test(name)) void orNull(remove(join(dir, name)));
    }
  }
}

/** One `response` of a 207 body. */
const ONE_RESPONSE = /<(?:[\w-]+:)?response[\s>][\s\S]*?<\/(?:[\w-]+:)?response>/g;

const XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** The path one `response` is about, as `pathKey` gives it. */
function hrefPath(response: string): string {
  const href = /<(?:[\w-]+:)?href>([^<]*)</.exec(response)?.[1] ?? '';
  const plain = href.trim().replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, dec?: string, hex?: string, name?: string) =>
    name ? (XML_ENTITIES[name] ?? all) : String.fromCharCode(dec ? Number(dec) : parseInt(hex!, 16)),
  );
  return pathKey(decodedPath(rewriteDestination(plain)));
}

/** What a PROPFIND says about a file, in one string: another version of the file has another one. Null for a folder. */
function stampOf(response: string): string | null {
  if (/<(?:[\w-]+:)?collection\b/.test(response)) return null;
  return ['getetag', 'getlastmodified', 'getcontentlength']
    .map((name) => new RegExp(`<(?:[\\w-]+:)?${name}>([^<]*)<`).exec(response)?.[1] ?? '')
    .join(' ');
}

/** A `pathKey` as a request target. */
function targetOf(path: string, folder: boolean): string {
  const text = path.replace(/[^A-Za-z0-9/._~-]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
  return `/${text}${folder ? '/' : ''}`;
}

/** `response` with a time of last change one minute earlier. */
function dated(response: string): string {
  return response.replace(/(<(?:[\w-]+:)?getlastmodified>)([^<]*)(?=<)/, (all, tag: string, text: string) => {
    const t = Date.parse(text);
    return Number.isNaN(t) ? all : tag + new Date(t - 60_000).toUTCString();
  });
}

/**
 * How long rclone may answer from the listing it has just read (`--dir-cache-time`): not at all. A program that writes
 * over a file empties it first. A listing made at that moment shows it empty, and with 50 ms that went to everybody who
 * asked in that time: the computer then read a file just saved as empty, without an error. The price: once a folder has
 * been deleted, rclone's clean-up timer (twice this time) starts again without a pause and keeps a processor busy, and
 * for every single file of a listing it reads the whole folder again.
 */
export const SERVE_LISTING_MS = 0;
/** After a change made here rclone is asked, or given time, for so long until its answer shows it. */
const SHOWN_WITHIN_MS = 100;

/**
 * The end of a listing that is whole. rclone ends one at the first name that is gone when it looks at it (x/net/webdav
 * `handlePropfindError`), still as a valid 207, and writes `Internal Server Error` behind it. For the computer the rest
 * of the folder would then be missing.
 */
const WHOLE_LISTING = /<\/(?:[\w-]+:)?multistatus>\s*$/;
/** A listing that was cut short is made again after these pauses (ms), then refused. */
const LISTING_AGAIN_MS = [20, 40, 80, 160, 320, 640, 1280];
/**
 * A read that rclone answers from a listing older than the file is asked again after these pauses (ms). It can still do
 * so when several requests look at one folder at the same time.
 */
const READ_AGAIN_MS = [15, 30, 60];
/** rclone says nothing for this long: counted as no answer. */
const SILENT_MS = 10_000;
/** How many files the hop remembers the version of that the computer has. */
const GIVEN_MAX = 20_000;
/** After a rename the computer asks for the file at once; later than this the answer needs no other time. */
const RENAMED_MS = 10_000;

const packed = promisify(gzip);

/** `work`, or `late` after `SILENT_MS`. */
async function limited<T, L>(work: Promise<T>, late: L): Promise<T | L> {
  const stop = new AbortController();
  try {
    return await Promise.race([work, delay(SILENT_MS, late, { signal: stop.signal, ref: false })]);
  } finally {
    stop.abort();
  }
}

// ─── The hop ─────────────────────────────────────────────────────────────

/** Start the hop in front of the WebDAV server on `127.0.0.1:<upstreamPort>`. */
export async function startShareHop(upstreamPort: number, opts: ShareHopOptions = {}): Promise<ShareHop> {
  const now = opts.now ?? (() => Date.now());
  const agent = new http.Agent({ keepAlive: true });
  const root = opts.root === undefined ? undefined : fromDisk(Buffer.from(opts.root, 'utf8'));
  const waits =
    root !== undefined && opts.deletes ? new WaitingDeletes({ ...opts.deletes, now, carryOut: (d) => carryOut(d) }) : null;
  const closing = new AbortController();
  const placing = new Set<Promise<void>>();
  let inFlight = 0;
  let last = 0;

  /**
   * A path as this machine's own file system takes it, without a slash at the end; null where that may be another name
   * than rclone's.
   */
  const onDisk = (path: string): string | null =>
    root === undefined || path === '' || path.split('/').some((p) => p === '.' || p === '..') || (sep !== '/' && /[\\:]/.test(path)) ? null : join(root, path);

  /** The shared folder is where a disk is mounted, as a whole: its device is not its parent's. Seen at the first look. */
  let rootIsDisk: boolean | null = null;
  let rootGone = false;
  /**
   * Whether the shared folder is there; the empty mount point of a disk is not. The disk may come back under another
   * number. Told when that changes.
   */
  const lookForRoot = async (): Promise<boolean> => {
    const look = Promise.all([root!, join(root!, '..')].map((p) => orNull(fs.stat(toDisk(p)))));
    const [st, above] = (await limited(look, null)) ?? [null, null];
    const isDisk = st !== null && above !== null && st!.dev !== above!.dev;
    const there = st?.isDirectory() === true && (!rootIsDisk || isDisk);
    if (there) rootIsDisk ??= isDisk;
    if (there === rootGone) {
      rootGone = !there;
      if (there) opts.say?.('info', `The shared folder is back: ${opts.root}`);
      else opts.say?.('warn', `The shared folder is not there any more: ${opts.root}. The computer gets an I/O error for it. It goes on by itself once the folder is back under this name.`);
    }
    return there;
  };
  /** Requests that come while one look is under way share it, so they go on in the order in which they came. */
  let rootLook: Promise<boolean> | null = null;
  const rootThere = (): Promise<boolean> =>
    (rootLook ??= lookForRoot().finally(() => {
      rootLook = null;
    }));

  /**
   * `to` is another spelling of `from` for this disk, which ignores case: one and the same entry of its folder. Resolves
   * with what gives it the new spelling. Two names of one file (a hard link) are two entries.
   */
  const sameEntry = async (from: string, to: string): Promise<(() => Promise<void>) | null> => {
    const [a, b] = [onDisk(from), onDisk(to)];
    if (a === null || b === null || a === b || !(await isSame(a, b))) return null;
    const [inA, inB] = [splitPath(a), splitPath(b)];
    if (!(await isSame(inA.dir, inB.dir))) return null;
    // Only its folder is spelled differently: there is nothing to rename, and nothing to remove either.
    if (inA.name === inB.name) return async () => undefined;
    return (await namesIn(inB.dir)).includes(inB.name) ? null : () => respell(a, b);
  };

  /** Which version of the file stands on the disk; '' when that cannot be told. */
  const versionOf = async (path: string): Promise<string> => {
    const disk = onDisk(path);
    const st = disk === null ? null : await orNull(fs.stat(toDisk(disk), { bigint: true }));
    return st?.isFile() ? `${st.mtimeNs} ${st.size} ${st.ino}` : '';
  };

  /** Everything known about the version that rclone's answer `body` is about; null for a folder. */
  const stampNow = async (path: string, body: string): Promise<string | null> => {
    const stamp = stampOf(body);
    return stamp === null ? null : `${stamp} | ${await versionOf(path)}`;
  };

  /** The version of each file whose content the computer has, as far as it came through here. */
  const given = new Map<string, string>();
  let forgotten = false;
  const gave = (path: string, version: string): void => {
    given.delete(path);
    given.set(path, version);
    if (given.size <= GIVEN_MAX) return;
    forgotten = true;
    given.delete(given.keys().next().value!);
  };
  /**
   * Files renamed while the computer had an older version of them, and when. Its rclone would take the time and size it
   * is shown right after the rename as those of its own old copy, and never fetch the
   * new content. So it is shown an earlier time once; its next look at the file then shows the difference.
   */
  const renamedOld = new Map<string, number>();

  /** Uploads refused, each named once until one of the file succeeds. */
  const refused = new Set<string>();
  const tellRefused = (path: string, status: number): void => {
    if (refused.has(path)) return;
    refused.add(path);
    const why =
      status === 403 ? 'the file is write-protected here'
      : status === 405 ? 'a folder has that name here'
      : status === 507 ? 'the disk is full'
      : `the local server answered ${status}`;
    opts.deletes?.say?.('warn', `Not saved here: ${nameForPerson(path)} (${why}). The computer keeps it and tries again.`);
  };

  const plainAnswer = (res: http.ServerResponse, status: number): void => {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    res.writeHead(status, status === 204 ? {} : { 'content-length': '0' });
    res.end();
  };

  const passAnswer = (ures: http.IncomingMessage, res: http.ServerResponse): void => {
    res.writeHead(ures.statusCode ?? 502, ures.statusMessage, forwardHeaders(ures.rawHeaders, { rewriteDestination: false }));
    ures.pipe(res);
    ures.once('error', () => res.destroy());
    ures.once('close', () => {
      if (!ures.complete) res.destroy();
    });
  };

  /** Forward as it came. `onAnswer` sees the status first. */
  const forward = (req: http.IncomingMessage, res: http.ServerResponse, onAnswer?: (status: number) => void): void => {
    const up = http.request(
      {
        host: '127.0.0.1',
        port: upstreamPort,
        method: req.method,
        path: req.url,
        headers: forwardHeaders(req.rawHeaders, { rewriteDestination: true }),
        agent,
      },
      (ures) => {
        onAnswer?.(ures.statusCode ?? 502);
        passAnswer(ures, res);
      },
    );
    up.once('error', () => plainAnswer(res, 502));
    req.once('error', () => up.destroy());
    res.once('close', () => {
      if (!res.writableFinished) up.destroy();
    });
    req.pipe(up);
  };

  /**
   * A PUT goes to rclone under a temporary name in the same folder, so rclone
   * still decides about the password, a read-only share, names and a missing
   * folder. Only a body that arrived whole and that rclone answered 2xx
   * replaces the target; in every other case the temporary file goes and the
   * target stays as it was.
   */
  const putWhole = (req: http.IncomingMessage, res: http.ServerResponse, dir: string): void => {
    const path = pathKey(decodedPath(req.url!));
    const t = putTarget(req.url!);
    if (!t) {
      plainAnswer(res, 400);
      return;
    }
    const arrival = waits?.begin(path);
    waits?.uploaded(path);
    let received = 0;
    let settled = false;
    const settle = (how: 'answered' | 'failed' | 'denied', stamp?: string | null): void => {
      if (settled) return;
      settled = true;
      // Without a valid password it was no upload.
      if (how !== 'denied') waits?.uploaded(path, how === 'answered' ? arrival?.turn : undefined);
      arrival?.end(how === 'answered', stamp);
    };
    res.once('close', () => {
      if (!res.writableFinished) waits?.uploaded(path);
    });
    const removeTmp = async (): Promise<void> => {
      const found = await findTmp(dir, t);
      if (found) await orNull(fs.unlink(toDisk(join(found.dir, found.entry))));
    };
    /** Resolves with what the file now looks like, if it was deleted while this was arriving. */
    const finish = async (): Promise<string | null | undefined> => {
      const found = req.complete ? await findTmp(dir, t) : null;
      const tmp = found && join(found.dir, found.entry);
      if (!found || !tmp || (await fs.stat(toDisk(tmp))).size !== received) throw new NotPlaced(500);
      await arrival?.ready;
      if (arrival && waits?.overtaken(path, arrival.turn)) {
        await fs.unlink(toDisk(tmp));
        return undefined;
      }
      // A file where the computer has deleted a folder. When something in that stays, `placeWhole` refuses.
      if (arrival && waits?.noted(path) === 'folder') await waits.clear(path, arrival);
      const name = t.carriesName ? found.entry.slice(t.tmp.length + 1) : t.name;
      await placeWhole(found.dir, name, tmp, req.headers['x-oc-mtime']?.toString(), waits?.isWish(path) ?? false);
      // The computer asks for the name it has sent, and takes the upload for failed when only another spelling is there.
      const placed = join(found.dir, name);
      const spelled = await otherCase(placed);
      if (spelled !== null) await respell(spelled, placed);
      const body = await listed(path, received, ownHeaders(req));
      if (!arrival || !waits) return undefined;
      const version = await versionOf(path);
      if (version) gave(path, version);
      return body !== null && waits.notedSince(path, arrival.turn) ? stampNow(path, body) : undefined;
    };

    const up = http.request(
      {
        host: '127.0.0.1',
        port: upstreamPort,
        method: 'PUT',
        path: t.url,
        // Sent in chunks: a body that breaks off is then ended properly towards rclone, which has finished with the
        // temporary file once it answers. Cut off itself, it would write what it has at some later moment.
        headers: withoutHeaders(forwardHeaders(req.rawHeaders, { rewriteDestination: true }), ['content-length', 'transfer-encoding']),
        agent,
      },
      (ures) => {
        const status = ures.statusCode ?? 502;
        if (status < 200 || status > 299) {
          settle(status === 401 ? 'denied' : 'failed');
          passAnswer(ures, res);
          if (status === 401) return;
          // 409: the folder is not there yet, and the computer makes it now.
          if (status !== 409) tellRefused(path, status);
          void orNull(removeTmp());
          return;
        }
        const body: Buffer[] = [];
        ures.on('data', (c: Buffer) => body.push(c));
        ures.once('error', () => undefined);
        ures.once('close', () => {
          const work = finish().then(
            (stamp) => {
              settle('answered', stamp);
              refused.delete(path);
              const headers = withoutHeaders(forwardHeaders(ures.rawHeaders, { rewriteDestination: false }), ['content-length', 'transfer-encoding']);
              const text = Buffer.concat(body);
              res.writeHead(status, ures.statusMessage, status === 204 ? headers : [...headers, 'Content-Length', String(text.length)]);
              res.end(status === 204 ? undefined : text);
            },
            async (err: unknown) => {
              settle('failed');
              await orNull(removeTmp());
              const status = err instanceof NotPlaced ? err.status : (err as NodeJS.ErrnoException).code === 'ENOSPC' ? 507 : 500;
              if (req.complete) tellRefused(path, status);
              plainAnswer(res, status);
            },
          );
          placing.add(work);
          void work.finally(() => placing.delete(work));
        });
      },
    );
    up.on('error', () => {
      if (settled) return;
      settle('failed');
      plainAnswer(res, 502);
      void orNull(removeTmp());
    });
    req.on('data', (c: Buffer) => {
      received += c.length;
    });
    req.once('error', () => undefined);
    req.once('close', () => {
      if (!req.complete) up.end();
    });
    req.pipe(up);
  };

  interface OwnAnswer {
    status: number;
    raw: string[];
    body: string;
  }

  /** A request of the hop's own; null when rclone gives no whole answer, or says nothing for `SILENT_MS`. */
  const ask = (method: string, target: string, headers: string[], body: Buffer = Buffer.alloc(0)): Promise<OwnAnswer | null> =>
    new Promise((resolve) => {
      const up = http.request(
        {
          host: '127.0.0.1',
          port: upstreamPort,
          method,
          path: target,
          headers: [...headers, 'Content-Length', String(body.length)],
          agent,
          timeout: SILENT_MS,
        },
        (ures) => {
          const got: Buffer[] = [];
          ures.on('data', (c: Buffer) => got.push(c));
          ures.once('error', () => resolve(null));
          ures.once('close', () =>
            resolve(ures.complete ? { status: ures.statusCode ?? 502, raw: ures.rawHeaders, body: Buffer.concat(got).toString('latin1') } : null),
          );
        },
      );
      up.once('timeout', () => up.destroy());
      up.once('error', () => resolve(null));
      up.end(body);
    });

  /** What rclone says about one path. */
  const lookAt = (target: string, headers: string[]): Promise<OwnAnswer | null> => ask('PROPFIND', target, [...headers, 'Depth', '0']);

  /**
   * An upload has just been put in place, and rclone may still answer from the listing before. Resolves with what it
   * says about the file once that is the new one; null when it never does.
   */
  const listed = async (path: string, size: number, headers: string[]): Promise<string | null> => {
    const disk = onDisk(path);
    const st = disk === null ? null : await orNull(fs.stat(toDisk(disk)));
    for (const end = Date.now() + SHOWN_WITHIN_MS; ; await delay(5)) {
      const a = await lookAt(targetOf(path, false), headers);
      if (a?.status === 207) {
        const at = Date.parse(/<(?:[\w-]+:)?getlastmodified>([^<]*)</.exec(a.body)?.[1] ?? '');
        const length = /<(?:[\w-]+:)?getcontentlength>(\d+)</.exec(a.body)?.[1];
        if (st && length === String(size) && (Number.isNaN(at) || at === Math.floor(st.mtimeMs / 1000) * 1000)) return a.body;
      }
      if (Date.now() >= end) return a?.status === 207 ? a.body : null;
    }
  };

  /** The headers a request of the hop's own takes over: the password above all, nothing about a body. */
  const ownHeaders = (req: http.IncomingMessage): string[] =>
    withoutHeaders(forwardHeaders(req.rawHeaders, { rewriteDestination: true }), [
      'content-length', 'transfer-encoding', 'content-type', 'accept-encoding', 'depth', 'destination', 'expect',
    ]);

  /** rclone's answer in place of our own; without one, 502. */
  const passOwn = async (res: http.ServerResponse, a: OwnAnswer | null, pack = false): Promise<void> => {
    if (!a) {
      plainAnswer(res, 502);
      return;
    }
    const headers = withoutHeaders(forwardHeaders(a.raw, { rewriteDestination: false }), ['content-length', 'transfer-encoding']);
    const text = Buffer.from(a.body, 'latin1');
    const body = pack ? await packed(text) : text;
    if (res.closed) return;
    res.writeHead(a.status, a.status === 204 ? headers : [...headers, ...(pack ? ['Content-Encoding', 'gzip'] : []), 'Content-Length', String(body.length)]);
    res.end(a.status === 204 ? undefined : body);
  };

  /** Asked first, so rclone decides about the password and whether there is anything to delete. Then noted, and answered 204. */
  const noteDelete = async (req: http.IncomingMessage, res: http.ServerResponse, w: WaitingDeletes, path: string): Promise<void> => {
    const turn = w.turn();
    let gaveUp = false;
    res.once('close', () => {
      gaveUp = true;
    });
    req.resume();
    const headers = ownHeaders(req);
    const a = await lookAt(req.url!, headers);
    const stamp = a?.status === 207 ? await stampNow(path, a.body) : null;
    // The computer no longer waits for the answer (this machine was asleep, say), so there the file is not deleted.
    if (gaveUp) return;
    if (a?.status !== 207) {
      void passOwn(res, a);
      return;
    }
    const held = w.hold({ path, folder: stamp === null, headers, stamp }, turn);
    const pause = held ? w.lastStepIn(path) : 0;
    if (pause > 0) {
      await delay(pause);
      w.answeredLate(path);
    }
    if (!res.closed) plainAnswer(res, held ? 204 : 503);
  };

  /** By the system itself, which never removes a folder with something in it. rclone would remove all of that too. */
  const removeFolder = async (disk: string, again = true): Promise<DeleteOutcome> => {
    try {
      await fs.rmdir(toDisk(disk));
      return 'deleted';
    } catch (err) {
      const { code } = err as NodeJS.ErrnoException;
      if (code === 'ENOENT') return sep === '/' ? 'deleted' : { failed: 'its name is spelled differently here' };
      if (code !== 'ENOTEMPTY' && code !== 'EEXIST') return { failed: code ?? 'unknown reason' };
      // What an upload that broke off left in it is nobody's file, and no upload is on its way there now.
      const names = await namesIn(disk);
      if (!again || !names.every((n) => TMP_NAME.test(n))) return 'not empty';
      await Promise.all(names.map((n) => orNull(fs.unlink(toDisk(join(disk, n))))));
      return removeFolder(disk, false);
    }
  };

  /** Carry a noted deletion out, unless the path is no longer what the computer deleted. A folder goes only when empty. */
  const carryOut = async (d: WaitingDelete): Promise<DeleteOutcome> => {
    if (!(await rootThere())) return 'unreachable';
    const target = targetOf(d.path, d.folder);
    const a = await lookAt(target, d.headers);
    if (!a) return 'unreachable';
    if (a.status === 404) return 'deleted';
    if (a.status !== 207) return { failed: `the local server answered ${a.status}` };
    // The disk is looked at last, directly before the deletion.
    const stamp = await stampNow(d.path, a.body);
    if (d.folder !== (stamp === null) || d.stamp !== stamp) return 'changed';
    if (d.folder) {
      const disk = onDisk(d.path);
      return disk === null ? { failed: 'its name is spelled differently here' } : limited(removeFolder(disk), 'unreachable');
    }
    const done = await ask('DELETE', target, d.headers);
    if (!done) return 'unreachable';
    return (done.status >= 200 && done.status <= 299) || done.status === 404 ? 'deleted' : { failed: `the local server answered ${done.status}` };
  };

  /** A request that brings something to `path`, or moves something there, together with the deletions that wait. */
  const forwardArrival = async (req: http.IncomingMessage, res: http.ServerResponse, w: WaitingDeletes, path: string): Promise<void> => {
    const moving = req.method === 'MOVE';
    const from = moving ? path : null;
    const to = req.method === 'MKCOL' ? path : pathKey(decodedPath(rewriteDestination(req.headers.destination?.toString() ?? '')));
    if (to === '') {
      forward(req, res);
      return;
    }
    const arrival: Arrival = from === null ? w.begin(to) : w.begin(to, from);
    res.once('close', () => arrival.end(false));
    await arrival.ready;
    // A folder where a deleted file still stands; or a folder that was deleted, which rclone would remove with all that
    // is in it here, also what the computer never saw. What the computer deleted there goes first, one by one.
    if (w.noted(to) === (req.method === 'MKCOL' ? 'file' : 'folder')) {
      const a = await lookAt('/', ownHeaders(req));
      if (a?.status !== 207) {
        req.resume();
        void passOwn(res, a);
        return;
      }
      if (!(await w.clear(to, arrival))) {
        req.resume();
        plainAnswer(res, req.method === 'MKCOL' ? 503 : 412);
        return;
      }
    }
    if (w.goneFor(to) > 0) await delay(w.goneFor(to));
    const had = from === null ? undefined : given.get(from);
    const is = from === null ? '' : await versionOf(from);
    const over = (status: number): void => {
      const done = status >= 200 && status <= 299;
      if (done && from !== null) {
        w.moved(from, to);
        for (const [p, version] of [...given]) {
          if (p === from || p.startsWith(`${from}/`)) {
            given.delete(p);
            gave(to + p.slice(from.length), version);
          }
        }
        if (is !== '' && (had === undefined ? forgotten : had !== is)) renamedOld.set(to, Date.now());
        else renamedOld.delete(to);
      }
      if (done && req.method !== 'MKCOL') w.uploaded(to, arrival.turn, true);
      // 405: the folder is there already, which is what a computer that deleted it now asks for.
      arrival.end(done || (req.method === 'MKCOL' && status === 405));
    };
    if (req.method !== 'MKCOL') {
      // rclone removes what stands at the new place first, a folder with all that is in it. The computer never asks for
      // that: it takes the place for empty, because the person has made the folder, or has saved something in it, since.
      const a = await lookAt(targetOf(to, false), ownHeaders(req));
      if (a?.status !== 207 && a?.status !== 404) {
        req.resume();
        void passOwn(res, a);
        return;
      }
      const same = await sameEntry(path, to);
      const disk = onDisk(to);
      const st = disk === null ? null : await orNull(fs.stat(toDisk(disk)));
      if (res.closed) return;
      if (same && moving) {
        // Only the case of the name changes: for rclone the new name is taken, by the file it is to rename.
        req.resume();
        const status = await same().then(() => 201, () => 403);
        if (status === 201) await delay(SHOWN_WITHIN_MS);
        over(status);
        plainAnswer(res, status);
        return;
      }
      if (same || st?.isDirectory() || (a.status === 207 && stampOf(a.body) === null)) {
        req.resume();
        plainAnswer(res, 412);
        return;
      }
      // A file that is spelled otherwise here: it is replaced, and afterwards the computer looks for the name it gave.
      const spelled = st && disk !== null ? await otherCase(disk) : null;
      if (spelled !== null) {
        await orNull(respell(spelled, disk!));
        await delay(SHOWN_WITHIN_MS);
      }
    } else {
      const disk = onDisk(to);
      const isFolder = disk !== null && (await orNull(fs.stat(toDisk(disk))))?.isDirectory() === true;
      const spelled = isFolder ? await otherCase(disk) : null;
      if (spelled !== null) {
        const a = await lookAt('/', ownHeaders(req));
        if (a?.status !== 207) {
          req.resume();
          void passOwn(res, a);
          return;
        }
        // What the computer has deleted in it, under its old spelling, goes first.
        const old = to.slice(0, to.lastIndexOf('/') + 1) + splitPath(spelled).name;
        if (w.noted(old) === 'folder') await w.clear(old, arrival);
        if (w.goneFor(old) > 0) await delay(w.goneFor(old));
        const still = await otherCase(disk!);
        if (still !== null) {
          req.resume();
          const status = await respell(still, disk!).then(() => 201, () => 403);
          await delay(SHOWN_WITHIN_MS);
          over(status);
          plainAnswer(res, status);
          return;
        }
      }
    }
    // For the computer this request has failed already.
    if (res.closed) return;
    forward(req, res, over);
  };

  /** One `response` as the computer gets it: nothing for a temporary file, and for a path whose deletion waits. */
  const shown = (one: string, listing: boolean, emptied: string | null, deleted?: ReadonlySet<string>): string => {
    if (TMP_HREF.test(one)) return '';
    const path = hrefPath(one);
    if (listing && (waits?.hides(path) || deleted?.has(path) || (emptied !== null && path !== emptied))) return '';
    const renamed = renamedOld.get(path);
    if (renamed === undefined) return one;
    if (!listing || Date.now() - renamed >= RENAMED_MS) renamedOld.delete(path);
    return Date.now() - renamed < RENAMED_MS ? dated(one) : one;
  };

  /** A folder's listing, passed on only when it is whole; or what rclone says about one file just renamed. */
  const forwardListing = async (req: http.IncomingMessage, res: http.ServerResponse, listing: boolean): Promise<void> => {
    const got: Buffer[] = [];
    req.on('data', (c: Buffer) => got.push(c));
    req.once('error', () => undefined);
    await new Promise((r) => req.once('close', r));
    if (!req.complete) return;
    const headers = withoutHeaders(forwardHeaders(req.rawHeaders, { rewriteDestination: true }), ['content-length', 'transfer-encoding', 'accept-encoding', 'expect']);
    const make = (): Promise<OwnAnswer | null> => ask('PROPFIND', req.url!, headers, Buffer.concat(got));
    const cutShort = (a: OwnAnswer | null): boolean => a?.status === 207 && !WHOLE_LISTING.test(a.body.slice(-200));
    const again = async (): Promise<OwnAnswer | null> => {
      for (const ms of LISTING_AGAIN_MS) {
        await delay(ms);
        if (res.closed) return null;
        const a = await make();
        if (!cutShort(a)) return a;
      }
      return null;
    };
    // What is deleted here from now on may still be in rclone's answer, and is no longer noted when that comes.
    const during = listing ? waits?.listing() : undefined;
    let a = await make();
    if (cutShort(a)) a = await (waits ? waits.hush(again()) : again());
    during?.end();
    if (res.closed) return;
    if (a?.status === 207) {
      const folder = pathKey(decodedPath(req.url!));
      const inIt = !listing || !waits?.anyNoted() ? [] : (a.body.match(ONE_RESPONSE) ?? []).filter((one) => !TMP_HREF.test(one)).map(hrefPath).filter((p) => p !== folder && !during?.deleted.has(p));
      const emptied = waits?.emptied(folder, inIt) ? folder : null;
      a.body = a.body.replace(ONE_RESPONSE, (one) => shown(one, listing, emptied, during?.deleted));
      if (listing) waits?.gives(folder, emptied === null ? inIt.filter((p) => !waits.hides(p)) : []);
    }
    await passOwn(res, a, a !== null && a.body.length > 1024 && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? '')));
  };

  /** A path whose deletion waits is gone for the computer; rclone still decides about the password. */
  const answerGone = async (req: http.IncomingMessage, res: http.ServerResponse): Promise<void> => {
    req.resume();
    const a = await lookAt(req.url!, ownHeaders(req));
    if (a?.status === 207) plainAnswer(res, 404);
    else void passOwn(res, a);
  };

  /**
   * Whether rclone's answer to a read is about the file that stands on the disk now. Its length comes from a listing,
   * which can be a little older, the content from the disk: a file just saved longer would arrive cut off and look whole.
   */
  const isAsOnDisk = async (path: string, answer: http.IncomingMessage): Promise<boolean> => {
    const { 'content-range': range, 'content-length': length, 'last-modified': time } = answer.headers;
    const partial = answer.statusCode === 206 || answer.statusCode === 416;
    if (!partial && answer.statusCode !== 200) return true;
    const size = partial ? /\/(\d+)$/.exec(range ?? '')?.[1] : length;
    const disk = onDisk(path);
    const st = disk === null ? null : await orNull(fs.stat(toDisk(disk)));
    if (!st?.isFile()) return true;
    const saved = Date.parse(time ?? '');
    return (size === undefined || Number(size) === st.size) && (Number.isNaN(saved) || saved === Math.floor(st.mtimeMs / 1000) * 1000);
  };

  const forwardRead = async (req: http.IncomingMessage, res: http.ServerResponse, path: string): Promise<void> => {
    req.resume();
    const headers = forwardHeaders(req.rawHeaders, { rewriteDestination: true });
    // Not an abort signal: on Bun its error can come up where nothing catches it, and that ends the whole share.
    let up: http.ClientRequest | undefined;
    res.once('close', () => {
      if (!res.writableFinished) up?.destroy();
    });
    const read = (): Promise<http.IncomingMessage | null> =>
      new Promise((resolve) => {
        up = http.request({ host: '127.0.0.1', port: upstreamPort, method: req.method, path: req.url, headers, agent }, (answer) => {
          answer.on('error', () => undefined);
          resolve(answer);
        });
        up.on('error', () => resolve(null));
        up.once('close', () => resolve(null));
        up.end();
      });
    for (let turn = 0; !res.closed; turn++) {
      const version = await versionOf(path);
      if (res.closed) return;
      const answer = await read();
      if (answer === null) {
        plainAnswer(res, 502);
        return;
      }
      const pause = READ_AGAIN_MS[turn];
      const fits = await isAsOnDisk(path, answer);
      // rclone broke off during that look, and nothing of it has gone to the computer yet.
      const broke = answer.destroyed;
      if (broke && pause === undefined) {
        plainAnswer(res, 502);
        return;
      }
      if (!broke && (fits || pause === undefined)) {
        const status = answer.statusCode ?? 502;
        if (version && req.method === 'GET' && status >= 200 && status <= 299) gave(path, version);
        passAnswer(answer, res);
        return;
      }
      answer.destroy();
      await delay(pause);
    }
  };

  // requestTimeout 0: an upload through the tunnel may take longer than Node's
  // default 300 s, and the hop must not cut it.
  // keepAliveTimeout 0: the tunnel uses its connections to the hop again. Node closes one after 6 s without a
  // request, and a request that comes at that moment fails: `rm -rf` in the computer then ends with an I/O error.
  const server = http.createServer({ requestTimeout: 0, keepAliveTimeout: 0 }, (req, res) => {
    inFlight++;
    last = now();
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      inFlight--;
      last = now();
    };
    res.once('close', end);

    if (root === undefined) {
      forward(req, res);
      return;
    }
    void rootThere().then((there) => {
      if (res.closed) return;
      if (there) {
        serve(req, res, root);
        return;
      }
      req.resume();
      plainAnswer(res, 503);
    });
  });

  const serve = (req: http.IncomingMessage, res: http.ServerResponse, root: string): void => {
    const method = req.method ?? '';
    const path = pathKey(decodedPath(req.url ?? ''));
    if (method === 'PUT') putWhole(req, res, root);
    else if (waits && path !== '' && method === 'DELETE') void noteDelete(req, res, waits, path);
    else if (waits && ['MKCOL', 'MOVE', 'COPY'].includes(method)) void forwardArrival(req, res, waits, path);
    else if (waits && ['GET', 'HEAD', 'PROPFIND'].includes(method) && waits.hides(path)) void answerGone(req, res);
    else if (method === 'PROPFIND' && (req.headers.depth !== '0' || renamedOld.has(path))) void forwardListing(req, res, req.headers.depth !== '0');
    else if (method === 'GET' || method === 'HEAD') void forwardRead(req, res, path);
    else forward(req, res);
  };

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, opts.host ?? '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  const port = (server.address() as AddressInfo).port;
  if (root !== undefined) void orNull(removeLeftovers(root, closing.signal));

  return {
    port,
    inFlight: () => inFlight,
    lastRequestAt: () => last,
    deletesText: () => waits?.stopText() ?? null,
    finishDeletes: async () => waits?.finish(),
    close: async () => {
      closing.abort();
      // While rclone can still be reached: a deletion that has begun is finished first.
      await waits?.end();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
        agent.destroy();
      });
      // A rename that has begun is finished first.
      await Promise.all(placing);
    },
  };
}
