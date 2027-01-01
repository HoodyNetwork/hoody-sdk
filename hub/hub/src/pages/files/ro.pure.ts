// The Files page's read-only helpers (split out of ro.ts so the terminal build shares them; the contract is at the top
// of ro.ts). ro.ts re-exports every name here and keeps openLink (window.open).
import { portAddress } from '@core';
import { ALIAS_FIRST, partOk, partsOf, type Entry } from './logic';

export type LinkKind = 'download' | 'zip' | 'view' | 'edit' | 'open';
const QUERY: Record<LinkKind, string> = { download: '?download=1', zip: '?zip&download=1', view: '?view', edit: '?edit', open: '' };
const LOSSY = '�';
/** Names of the pictures, PDFs, videos and sounds a browser shows in a tab of its own. An SVG is text: it is not here. */
const BROWSER_SHOWS = /.\.(?:png|jpe?g|gif|webp|avif|bmp|ico|pdf|mp4|webm|ogv|mp3|ogg|oga|opus|wav|flac)$/i;

/** Enough of a computer to build its files-program address. */
export interface LinkComputer { readonly id: string; readonly project_id: string; readonly server_name: string }

/** First parts the WebDAV-style surface reads as the program itself, not a file. */
export const reservedWebdav = (parts: readonly string[]): boolean =>
  (parts[0] === 'api' && parts[1] === 'v1') || parts[0] === '__hoody-files__' || !!parts[0]?.startsWith('hoody-files-assets_');

export function fileLink(c: LinkComputer, path: string, kind: LinkKind): string {
  const base = portAddress({ id: c.project_id }, { id: c.id, server_name: c.server_name }, 1, 'files');
  if (!base.startsWith('https://')) return '';
  const parts = partsOf(path);
  // What blockedPath refuses (a lossy name, a part core can't send) is refused here too; only depth is no limit for
  // a link.
  if (parts.length === 0 || parts[0]!.startsWith('\\') || parts.some((p) => p.includes(LOSSY) || !partOk(p))) return '';
  const enc = parts.map(encodeURIComponent);
  const root = base.replace(/\/+$/, '');
  if (kind === 'zip' || kind === 'download') {
    // The REST read, never the WebDAV-style `/<path>?download`: on a folder (one that replaced the file since the
    // listing) that path starts a download INTO the folder, a change. The REST path's first part may be one of the
    // program's own commands (stat, glob ...): not addressable here.
    if (ALIAS_FIRST.has(parts[0]!)) return '';
    return `${root}/api/v1/files/${enc.join('/')}${QUERY[kind]}`;
  }
  // The WebDAV-style surface keeps these first parts for the program itself: its API, its openapi, its page assets.
  if (reservedWebdav(parts)) return '';
  // The program's ?view page shows text only. A file a browser draws itself opens at its own address, which the program
  // answers inline with the file's type.
  if (kind === 'view' && BROWSER_SHOWS.test(parts.at(-1)!)) return `${root}/${enc.join('/')}`;
  return `${root}/${enc.join('/')}${QUERY[kind]}`;
}

// ── Previews ─────────────────────────────────────────────────────────────────────────────────────────
/** The thumbnail is asked at this box and read at most this many bytes. */
export const THUMB_SIZE = '1024';
export const THUMB_BYTES = 512 * 1024;
/** The same for a row's tile, 44 px on a screen of up to three dots a pixel. An answer over the bound is not shown. */
export const ROW_THUMB_SIZE = '128';
export const ROW_THUMB_BYTES = 96 * 1024;
/** Text previews read the first lines, at most this many bytes. */
export const TEXT_LINES = 400;
export const TEXT_BYTES = 256 * 1024;
/** The lines a text preview asks: one past TEXT_LINES, so a file of exactly TEXT_LINES lines is known to end there. */
export const TEXT_ASK = `1-${TEXT_LINES + 1}`;
/** The lines shown, asked again on their own when the look-ahead line made TEXT_ASK too big to read. */
export const TEXT_FIRST = `1-${TEXT_LINES}`;
/** A text preview from the lines read (TEXT_ASK): at most TEXT_LINES of them, and `more` only when the file holds a
 *  line past those (the extra line was answered). One trailing newline ends the last line, never starts another. */
export function textPreview(text: string): { text: string; lines: number; more: boolean } {
  const body = text.endsWith('\n') ? text.slice(0, -1) : text;
  const all = body === '' ? [] : body.split('\n');
  const more = all.length > TEXT_LINES;
  const kept = more ? all.slice(0, TEXT_LINES) : all;
  return { text: kept.join('\n'), lines: kept.length, more };
}

const IMAGE_EXT: ReadonlySet<string> = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'tif', 'tiff', 'avif', 'heic']);
export type PreviewKind = 'image' | 'text';
export function previewKind(name: string): PreviewKind {
  const dot = name.lastIndexOf('.');
  return dot > 0 && IMAGE_EXT.has(name.slice(dot + 1).toLowerCase()) ? 'image' : 'text';
}

const starts = (b: Uint8Array, sig: readonly number[], at = 0) => b.length >= at + sig.length && sig.every((x, i) => b[at + i] === x);
function imageType(b: Uint8Array): string | null {
  if (starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (starts(b, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (starts(b, [0x47, 0x49, 0x46, 0x38])) return 'image/gif';
  if (starts(b, [0x52, 0x49, 0x46, 0x46]) && starts(b, [0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  return null;
}
export function imageDataUrl(b: Uint8Array): string | null {
  const type = imageType(b);
  if (!type) return null;
  let bin = '';
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return `data:${type};base64,${btoa(bin)}`;
}

// C0 and C1 controls but tab and line feed, DEL, and the bidirectional and invisible format characters:
// written out, so a preview cannot redraw itself or reorder what it shows.
const UNSAFE = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;
const hex = (n: number, w: number) => n.toString(16).toUpperCase().padStart(w, '0');
/** Writes out the characters above as `\xNN` / `\uNNNN` (tab and line feed kept). Shared: Open with's safeLabel. */
export function escapeUnsafe(s: string): string {
  return s.replace(UNSAFE, (ch) => {
    const n = ch.charCodeAt(0);
    return n < 0x100 ? `\\x${hex(n, 2)}` : `\\u${hex(n, 4)}`;
  });
}
/** A text preview from the bytes TEXT_ASK answered. The look-ahead line only says the file goes on: it is never read as
 *  text, so a NUL (or anything else) in it never hides the lines before it. Null when the shown lines are not text. */
export function textPreviewOf(b: Uint8Array): { text: string; lines: number; more: boolean } | null {
  let end = -1;
  for (let i = 0, n = 0; i < b.length; i++) if (b[i] === 0x0a && ++n === TEXT_LINES) { end = i; break; }
  if (end >= 0 && end + 1 < b.length) {
    const t = textOf(b.subarray(0, end + 1));
    return t === null ? null : { ...textPreview(t), more: true };
  }
  const t = textOf(b);
  return t === null ? null : textPreview(t);
}
export function textOf(b: Uint8Array): string | null {
  if (b.includes(0)) return null;
  // ignoreBOM: a leading BOM is kept, so it is written out like any other.
  return escapeUnsafe(new TextDecoder('utf-8', { ignoreBOM: true }).decode(b).replace(/\r\n/g, '\n'));
}

// ── Find by name (?q=) ──────────────────────────────────────────────────────────────────────────────────
export const FIND_MAX_BYTES = 512;
/** The program stops a search at this many matches. */
export const FIND_CAP = 1000;
const enc = new TextEncoder();
export function findQuery(raw: string): string | null {
  const q = raw.trim();
  if (!q.replace(/[/\\]/g, '')) return null;
  if (enc.encode(q).length > FIND_MAX_BYTES || enc.encode(q.toLowerCase()).length > FIND_MAX_BYTES) return null;
  return q;
}

/** One match: its full path, and an Entry named by its path below the searched folder. `twin`: another match has the
 *  same path, so nobody can say which of the two it opens. */
export interface Found extends Entry { readonly path: string; readonly twin?: true }
const obj = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);
const count = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

export function foundOf(raw: unknown, base: string): { items: Found[]; capped: boolean } | null {
  const d = obj(raw);
  if (!d || !Array.isArray(d.entries) || typeof d.path !== 'string') return null;
  const norm = (p: string) => '/' + partsOf(p).join('/');
  // The answer names the folder it searched; another folder's answer is not this search's, even when empty.
  if (norm(d.path) !== norm(base)) return null;
  // The files program up to 0.43 writes every '\' of a match's path as '/' (a folder's listing and the search in files
  // keep it). So the searched folder is looked for by its real name and as written there, and its real name goes back in front.
  const own = base === '/' ? '/' : `${norm(base)}/`;
  const slashed = norm(own.replaceAll('\\', '/')) + (base === '/' ? '' : '/');
  const items: Found[] = [];
  const times = new Map<string, number>();
  for (const e of d.entries) {
    const x = obj(e);
    if (!x || typeof x.name !== 'string' || typeof x.is_dir !== 'boolean') return null;
    const parts = partsOf(x.name);
    if (!x.name.startsWith('/') || parts.some((p) => p === '.' || p === '..')) return null;
    const said = '/' + parts.join('/');
    const prefix = said.startsWith(own) ? own : slashed;
    // Matches come back as paths from the computer's top; one outside the searched folder is no answer to this search.
    if (!said.startsWith(prefix) || said.length === prefix.length) return null;
    const name = said.slice(prefix.length), path = own + name;
    const secs = count(x.modified);
    times.set(path, (times.get(path) ?? 0) + 1);
    items.push({ path, name, dir: x.is_dir, size: x.is_dir ? null : count(x.size), modified: secs === null ? null : secs * 1000, lossy: path.includes(LOSSY) });
  }
  // `c\d.txt` and `c/d.txt` come back as one path twice: whatever matches the first matches the second, so a file that
  // really has the path is never alone here while the other one is in the answer too.
  return { items: items.map((f) => (times.get(f.path)! > 1 ? { ...f, twin: true as const } : f)), capped: d.entries.length >= FIND_CAP };
}

/** One line of a file that holds the text looked for. `size` is not in the answer. */
export interface TextHit extends Found { readonly line: number; readonly text: string }
/** At most this many lines are asked for, and of one file. */
export const TEXT_HITS = 300;
export const TEXT_HITS_FILE = 20;
/** The lines a search inside files found, or null when the answer is not one for `base`. `cut`: it stopped before the end, so
 *  "nothing" then only means that it ran out of time. */
export function textHitsOf(raw: unknown, base: string): { items: TextHit[]; cut: boolean } | null {
  const d = obj(raw);
  const norm = (p: string) => '/' + partsOf(p).join('/');
  if (!d || !Array.isArray(d.matches) || typeof d.path !== 'string' || typeof d.truncated !== 'boolean' || norm(d.path) !== norm(base)) return null;
  const prefix = `${norm(base)}/`;
  const items: TextHit[] = [];
  for (const m of d.matches) {
    const x = obj(m);
    const line = count(x?.line_number);
    if (!x || typeof x.path !== 'string' || typeof x.line !== 'string' || line === null) return null;
    const path = norm(x.path);
    if (!path.startsWith(prefix) || path.length === prefix.length || partsOf(path).some((p) => p === '.' || p === '..')) return null;
    items.push({ path, name: path.slice(prefix.length), dir: false, size: null, modified: null, lossy: path.includes(LOSSY), line, text: x.line });
  }
  return { items, cut: d.truncated || items.length >= TEXT_HITS };
}
/** Files that keep secrets, by their name: a line found in one stands covered until the person asks for it. */
const KEY_FILE = /(?:^|[._-])id_(?:rsa|dsa|ecdsa|ed25519).*$|(?:(?:^|[._-])(?:rsa|dsa|ecdsa|ed25519)|\.(?:pem|key|p8|ppk|ovpn|jwk))(?:[ ._-](?:bak|backup|old|orig|save|copy|txt|\(?\d+\)?))*~?$/i;
const SECRET_FILE = /^\.env(?:rc|~)$|\.env\d*(?:[ ._-].*)?$|^env\.(?:local|dev|development|test|stage|staging|prod|production|txt)$|(?:^|[._-])kubeconfig(?:[^a-z].*)?$|(?:^|[._-])vault\.(?:ya?ml|json|txt)$|^\.(?:npmrc|netrc|pgpass|pypirc|dockerconfigjson|my\.cnf|s3cfg|yarnrc|boto|authinfo)(?:[^a-z].*)?$|^(?:my\.cnf|pgpass\.conf|rclone\.conf)$|^auth(?: copy| ?\(\d+\))?\.(?:json|ya?ml|toml|ini|txt)$|\.tf(?:vars|state)(?:\..*)?$/i;
/** A name that says it itself, with any ending: "passwords.txt", "credentials (1).json", "serviceAccountKey.json". */
const SECRET_WORD = /(?:secret|credential|passwd|passwo?rd|(?:api|access|private|secret|ssh|deploy|signing|master|encryption|recovery)[ _-]?key|(?:recovery|backup)[ _-]?code|service[ _-]?account(?:[ _-]?key)?|(?:auth|access|refresh|api|bearer|my)token|(?:^|[^a-z])(?:token|cred))s?(?:[ _-]?(?:list|config|cache))?(?:[^a-z].*)?$|(?:^|[^a-z])(?:pass|pwds?)(?:\.[a-z]+)?$/i;
/** Loose notes and tables: what stands before a colon may be the value as well, so no name is left standing. */
const LOOSE_FILE = /\.(?:txt|csv|tsv|md|log|sql)(?:[^a-z].*)?$/i;
const SECRET_PATH = /(?:^|\/)(?:\.docker\/config\.json|\.kube\/config|\.aws\/config|\.ssh\/identity|\.?config\/gh\/hosts\.yml)(?:[^a-z/][^/]*)?$|(?:^|\/)\.?secrets?\//i;
/** Code, pages and examples may carry such a name and keep nothing. Not .py, .h, .php and the like: small projects keep their passwords there. */
const PLAIN_FILE = /\.(?:[cm]?[jt]sx?|go|rs|java|kt|swift|c|cpp|vue|svelte|html|s?css|example|sample|template|dist|pub)$/i;
/** A line that clearly gives a name its value: `NAME=value`, `"name": value`, `name: value`. */
const NAMED = /^\s*((?:export\s+)?[A-Za-z_]\w*\s*=|"[\w.-]+"\s*:|[A-Za-z_][\w-]*:(?=\s))\s*(\S.*)$/;
const COVER = '••••••';
/** The line of such a file with its value covered: a clear name stays, any other line is covered whole. null: no such file. */
export function covered(path: string, line: string): string | null {
  const file = path.slice(path.lastIndexOf('/') + 1);
  if (PLAIN_FILE.test(file)) return null;
  if (KEY_FILE.test(file)) return COVER;
  if (!SECRET_FILE.test(file) && !SECRET_WORD.test(file) && !SECRET_PATH.test(path)) return null;
  if (LOOSE_FILE.test(file)) return COVER;
  const [, name, value = ''] = NAMED.exec(line) ?? [];
  // The last line of a value over several lines: what stands before its "=" is part of the value, no name.
  const end = value.trimEnd().replace(/[,;]$/, '').trimEnd();
  const tail = /^["'=]+$/.test(end) || (/["']$/.test(end) && !/["']/.test(end.slice(0, -1)));
  return name && !tail ? `${name}${COVER}` : COVER;
}

/** The part of a long line around the text looked for. */
export function around(line: string, q: string, most = 90): string {
  const at = Math.max(0, line.toLowerCase().indexOf(q.toLowerCase()));
  const from = line.length <= most || at < most / 2 ? 0 : Math.min(at - 30, line.length - most);
  const cut = line.slice(from, from + most).trim();
  return `${from > 0 ? '…' : ''}${cut}${from + most < line.length ? '…' : ''}`;
}
