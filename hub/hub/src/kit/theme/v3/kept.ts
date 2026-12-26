// kept.ts: how a person's own themes and dashboards are written down in their account's vault: the list
// (`hoody.hub-themes`), one key per theme (`hoody.hub-theme.<id>`), and a theme as a file. Reading, and single changes
// of the list as plain functions; keeper.ts sends them in the right order. The Hub and the `hoody` program share both.
//
// - The list's name and place count; the copies in a theme's own key only serve to rebuild a lost list.
// - Keys this version does not know are kept and written back (every change is laid on the value as it was read), except
//   inside a document, which has its own reader (read.ts). A `v` above 1 is read as far as it goes and never written.
// - Deleting marks an entry (`gone`); its document stays until its room is needed.
//
// Pure: values in, values out.
import { scanBounded } from '../json';
import { NAME_MAX, themeText } from '../schema';
import { CATALOGUE_VERSION } from './catalogue';
import { connectionsOf, isOwnId, type OwnConnections } from './connections';
import { THEME_VERSION } from './contract';
import { PLACES, type Place } from './draft';
import { canonicalText, readStored, type ReadV3 } from './read';
import { isObj } from './short';
import { isCodeLikeText } from './text';
import type { Json } from './walk';

type O = Record<string, Json>;

export const LIST_KEY = 'hoody.hub-themes';
export const THEME_KEY = 'hoody.hub-theme.';
export const themeKey = (id: string): string => THEME_KEY + id;
/** Bytes all these keys' values may take together. */
export const ROOM = 96 * 1024;
export const KEPT_MAX = 20;
export const GONE_MAX = 5;
export const FILE_MAX = 64 * 1024;
const ID = /^[a-z0-9]{8}$/;
export const isThemeId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);
/** The id a theme's key names, or null for any other key. */
export const idOfKey = (key: string): string | null => (key.startsWith(THEME_KEY) && ID.test(key.slice(THEME_KEY.length)) ? key.slice(THEME_KEY.length) : null);

const encoder = new TextEncoder();
export const bytesOf = (text: string): number => encoder.encode(text).length;

const LETTERS = 'abcdefghijklmnopqrstuvwxyz0123456789';
/** A new id. Bytes of 252 and more are thrown away, so every letter is equally likely. */
export function newThemeId(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  let id = '';
  while (id.length < 8) for (const b of random(16)) if (b < 252 && id.length < 8) id += LETTERS[b % 36]!;
  return id;
}

// ---------------------------------------------------------------- names

/** A name a theme may have, or null: the document's own rule for `name`. */
export function themeName(v: unknown): string | null {
  const s = themeText(typeof v === 'string' ? v.trim() : v, NAME_MAX);
  return s === null || isCodeLikeText(s) ? null : s;
}
const fold = (s: string): string => s.normalize('NFKC').toLowerCase();
/** `name`, or "name 2", "name 3" … when it is taken. */
export function freeName(name: string, taken: readonly string[]): string {
  const used = new Set(taken.map(fold));
  if (!used.has(fold(name))) return name;
  for (let n = 2; ; n++) {
    const end = ` ${n}`;
    const next = [...name].slice(0, NAME_MAX - end.length).join('').trimEnd() + end;
    if (!used.has(fold(next))) return next;
  }
}

// ---------------------------------------------------------------- the list

export interface KeptEntry {
  readonly id: string;
  readonly name: string;
  readonly place: Place;
  readonly draft: boolean;
  /** When it was deleted (ms); null: it is not. */
  readonly gone: number | null;
  readonly at: number;
  readonly bytes: number;
}
export interface KeptList {
  /** Every entry that reads, in the stored order. */
  readonly entries: readonly KeptEntry[];
  /** The word under `active`, as it stands; null: never chosen. `drawnOf` says what it means. */
  readonly active: string | null;
  /** The value as it was read: what a change is laid on. */
  readonly raw: O;
}
/** `none`: there is no list. `newer`: made by a newer Hub or program, never written over. */
export type ListRead = { k: 'ok' | 'newer'; list: KeptList } | { k: 'none'; list: KeptList } | { k: 'broken' };

const count = (v: unknown): number => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : 0);
const isPlace = (v: unknown): v is Place => PLACES.includes(v as Place);
function entryOf(raw: Json): KeptEntry | null {
  if (!isObj(raw) || !isThemeId(raw.id) || !isPlace(raw.place)) return null;
  const name = themeName(raw.name);
  return name === null ? null : { id: raw.id, name, place: raw.place, draft: raw.draft === true, gone: raw.gone === undefined ? null : count(raw.gone), at: count(raw.at), bytes: count(raw.bytes) };
}
function listOf(raw: O): KeptList {
  const seen = new Set<string>();
  const entries = (raw.themes as Json[]).flatMap((x) => {
    const e = entryOf(x);
    if (!e || seen.has(e.id)) return [];
    seen.add(e.id);
    return [e];
  });
  return { entries, active: typeof raw.active === 'string' ? raw.active : null, raw };
}
export const NO_LIST: KeptList = Object.freeze({ entries: [], active: null, raw: { v: 1, themes: [] } });

const parsed = (text: string): O | null => {
  const r = scanBounded(text, 'v3-kept');
  return r.ok && isObj(r.value) ? r.value : null;
};
const versionOf = (raw: O): 'ok' | 'newer' | null => (raw.v === 1 ? 'ok' : typeof raw.v === 'number' && raw.v > 1 ? 'newer' : null);

/** The stored list; `null` for a key that is not there. */
export function readList(text: string | null): ListRead {
  if (text === null) return { k: 'none', list: NO_LIST };
  const raw = parsed(text);
  const k = raw && versionOf(raw);
  if (!raw || !k || !Array.isArray(raw.themes)) return { k: 'broken' };
  return { k, list: listOf(raw) };
}
export const listText = (list: KeptList): string => JSON.stringify(list.raw);

export const isOwn = (active: string | null): string | null => (active?.startsWith('own:') && ID.test(active.slice(4)) ? active.slice(4) : null);
export type Drawn = { k: 'full' | 'simple' } | { k: 'own'; id: string } | { k: 'full'; why: 'missing' | 'gone' | 'draft' | 'place' | 'unknown' };
/** What a stored word draws. An own theme counts only while it is there, in place of Home, no draft and not deleted. */
export function drawnOf(active: string | null, list: KeptList): Drawn {
  if (active === null || active === 'full') return { k: 'full' };
  if (active === 'simple') return { k: 'simple' };
  const id = isOwn(active);
  if (id === null) return { k: 'full', why: 'unknown' };
  const e = list.entries.find((x) => x.id === id);
  if (!e) return { k: 'full', why: 'missing' };
  return e.gone !== null ? { k: 'full', why: 'gone' } : e.draft ? { k: 'full', why: 'draft' } : e.place !== 'home' ? { k: 'full', why: 'place' } : { k: 'own', id };
}

// ---------------------------------------------------------------- changes of the list

/** Why a change of the list cannot be made. `gone`: the theme is no longer there. `name`: no name, or one that is taken. */
export type No = 'gone' | 'name' | 'many';
/** One change. Laid on a list that has it already, it gives the same list: so a list read again after a lost answer, or
 *  after another device wrote, says by itself whether anything is left to do. */
export type Edit = (list: KeptList) => KeptList | No;

/** Lays `keys` on an object; undefined takes a key away. */
function lay(raw: O, keys: Readonly<Record<string, Json | undefined>>): O {
  const out: O = { ...raw };
  for (const [key, v] of Object.entries(keys)) if (v === undefined) delete out[key]; else out[key] = v;
  return out;
}
const isEntry = (x: Json, id: string): x is O => isObj(x) && x.id === id;
const withThemes = (list: KeptList, themes: Json[], keys: Readonly<Record<string, Json | undefined>> = {}): KeptList => listOf(lay(list.raw, { ...keys, themes }));
const themesOf = (list: KeptList): Json[] => list.raw.themes as Json[];
const alive = (list: KeptList, but?: string): KeptEntry[] => list.entries.filter((e) => e.gone === null && e.id !== but);
const setEntry = (list: KeptList, id: string, keys: Readonly<Record<string, Json | undefined>>, top: Readonly<Record<string, Json | undefined>> = {}): KeptList =>
  withThemes(list, themesOf(list).map((x) => (isEntry(x, id) ? lay(x, keys) : x)), top);
const at = (list: KeptList, id: string): KeptEntry | undefined => list.entries.find((e) => e.id === id);

export type EntryFacts = Pick<KeptEntry, 'id' | 'name' | 'place' | 'draft' | 'at' | 'bytes'>;
/** Puts a theme on the list, or its new facts (its name stays the list's once it is there). */
export const listed = (f: EntryFacts): Edit => (list) => {
  const e = at(list, f.id);
  if (e && e.gone !== null) return 'gone';
  if (e) return setEntry(list, f.id, { place: f.place, at: f.at, bytes: f.bytes });
  if (alive(list).length >= KEPT_MAX) return 'many';
  const entry: O = { id: f.id, name: freeName(f.name, alive(list).map((x) => x.name)), place: f.place, ...(f.draft ? { draft: true } : {}), at: f.at, bytes: f.bytes };
  return withThemes(list, [...themesOf(list), entry]);
};
export const renamed = (id: string, to: string): Edit => (list) => {
  const e = at(list, id);
  if (!e || e.gone !== null) return 'gone';
  const name = themeName(to);
  return name === null || alive(list, id).some((x) => fold(x.name) === fold(name)) ? 'name' : setEntry(list, id, { name });
};
/** Uses a theme: no draft any more, and in place of Home also the one that is on. */
export const used = (id: string): Edit => (list) => {
  const e = at(list, id);
  return !e || e.gone !== null ? 'gone' : setEntry(list, id, { draft: undefined }, e.place === 'home' ? { active: `own:${id}` } : {});
};
export const switched = (to: 'full' | 'simple'): Edit => (list) => withThemes(list, themesOf(list), { active: to });
/** Marks it deleted; Full is on when it was. */
export const deleted = (id: string, now: number): Edit => (list) => {
  const e = at(list, id);
  if (!e) return 'gone';
  return e.gone !== null ? list : setEntry(list, id, { gone: now }, list.active === `own:${id}` ? { active: 'full' } : {});
};
export const broughtBack = (id: string): Edit => (list) => {
  const e = at(list, id);
  if (!e) return 'gone';
  if (e.gone === null) return list;
  if (alive(list).length >= KEPT_MAX) return 'many';
  return setEntry(list, id, { gone: undefined, name: freeName(e.name, alive(list).map((x) => x.name)) });
};
/** Takes deleted entries out for good; one that was brought back meanwhile stays. */
export const dropped = (ids: readonly string[]): Edit => (list) => {
  const out = goneFirst(list).map((e) => e.id).filter((id) => ids.includes(id));
  return withThemes(list, themesOf(list).filter((x) => !out.some((id) => isEntry(x, id))));
};
/** Takes an entry out whose document is not there, deleted or not. */
export const forgotten = (id: string): Edit => (list) => withThemes(list, themesOf(list).filter((x) => !isEntry(x, id)), list.active === `own:${id}` ? { active: 'full' } : {});

/** Deleted entries, the longest deleted first. */
export const goneFirst = (list: KeptList): KeptEntry[] => list.entries.filter((e) => e.gone !== null).sort((a, b) => a.gone! - b.gone!);

/**
 * Makes room for theme `id` in one of its `sizes` (the wished one first, then a smaller one). Says which deleted themes
 * have to go for good and which size fits, or null when none does. Nothing that is not deleted ever makes room.
 */
export function roomFor(list: KeptList, id: string, sizes: readonly number[]): { drop: string[]; size: number } | null {
  // An entry's own line in the list, for one that is not on it yet.
  const line = at(list, id) ? 0 : 200;
  const others = list.entries.filter((e) => e.id !== id);
  const base = bytesOf(listText(list)) + line + others.reduce((n, e) => n + e.bytes, 0);
  for (let i = 0; i < sizes.length; i++) {
    let total = base + sizes[i]!;
    const drop: string[] = [];
    for (const e of goneFirst(list)) {
      if (total <= ROOM) break;
      if (e.id === id) continue;
      total -= e.bytes;
      drop.push(e.id);
    }
    if (total <= ROOM) return { drop, size: i };
  }
  return null;
}

// ---------------------------------------------------------------- one theme

export interface Version {
  readonly document: Json;
  readonly connections: OwnConnections;
}
export interface KeptTheme extends Version {
  readonly id: string;
  readonly name: string;
  readonly place: Place;
  readonly draft: boolean;
  readonly at: number;
  /** The own entries that had a connection at any time, also one that is removed: their examples never show again. The list
   *  belongs to the theme, not to a version, and only grows. A file does not carry it. */
  readonly everConnected: readonly string[];
  /** The version before the last change; null: none is kept. */
  readonly before: (Version & { readonly at: number }) | null;
  readonly raw: O;
}
export type ThemeRead = { k: 'ok' | 'newer'; theme: KeptTheme } | { k: 'broken' };

const idsOf = (connections: unknown): string[] => (isObj(connections) ? Object.keys(connections) : []);
/** A connection that does not read counts too, so this looks at the stored value. A record without the list says it by
 *  its two versions. */
function everOf(raw: O): readonly string[] {
  const stored = Array.isArray(raw.everConnected) ? raw.everConnected : isObj(raw.before) ? idsOf(raw.before.connections) : [];
  return [...new Set([...stored, ...idsOf(raw.connections)].filter(isOwnId))];
}

/** The value of a theme's key. Its document is not judged here (documentOf). */
export function readTheme(text: string, id: string): ThemeRead {
  const raw = parsed(text);
  const k = raw && versionOf(raw);
  if (!raw || !k || raw.id !== id || !isObj(raw.document)) return { k: 'broken' };
  const b = isObj(raw.before) && isObj(raw.before.document) ? raw.before : null;
  return {
    k,
    theme: {
      id, name: themeName(raw.name) ?? themeName(raw.document.name) ?? id, place: isPlace(raw.place) ? raw.place : 'beside', draft: raw.draft === true, at: count(raw.at),
      document: raw.document, connections: connectionsOf(raw.connections), everConnected: everOf(raw),
      before: b && { document: b.document!, connections: connectionsOf(b.connections), at: count(b.at) }, raw,
    },
  };
}
/** A stored document through the Hub's reader. */
export function documentOf(document: Json): ReadV3 {
  return readStored(canonicalText(document));
}
/** A document of a later version than this reader knows: refused by it, and not a broken one. */
export const madeNewer = (document: Json): boolean =>
  isObj(document) && ((typeof document.v === 'number' && document.v > THEME_VERSION) || (document.v === THEME_VERSION && typeof document.cv === 'number' && document.cv > CATALOGUE_VERSION));
export type ThemeFacts = Pick<KeptTheme, 'id' | 'name' | 'place' | 'draft' | 'at' | 'everConnected'> & Version;
/** The text of a theme's key. `on`: the value it replaces, whose unknown keys stay. What is connected now joins
 *  `everConnected` here, so no way of writing a theme leaves it out. */
export function recordText(f: ThemeFacts, before: (Version & { at: number }) | null, on: O = {}): string {
  return JSON.stringify(lay(on, {
    v: 1, id: f.id, name: f.name, place: f.place, draft: f.draft ? true : undefined, at: f.at, document: f.document, connections: f.connections as unknown as Json,
    everConnected: [...new Set([...f.everConnected, ...Object.keys(f.connections)])],
    before: before ? { at: before.at, document: before.document, connections: before.connections as unknown as Json } : undefined,
  }));
}

// ---------------------------------------------------------------- a theme as a file

export const FILE_KIND = 'hoody-theme';
/** The file of a theme: the document under the list's name, and its place. Never a computer, never a connection. */
export function themeFile(name: string, place: Place, document: Json): string {
  return `${JSON.stringify({ kind: FILE_KIND, v: 1, name, place, document: isObj(document) ? { ...document, name } : document }, null, 2)}\n`; // reason: the text of a file the person saves, never drawn on a page
}
/** A file name every system takes; a name without one usable letter gives "theme". */
export const fileNameOf = (name: string): string => `${name.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'theme'}.hoody-theme.json`;

export type FileRead =
  | { ok: true; name: string; place: Place; read: Extract<ReadV3, { ok: true }> }
  /** `size`: too large. `kind`: no theme. `newer`: made by a newer Hoody. `refused`: the reader's code and path. */
  | { ok: false; why: 'size' | 'kind' | 'newer' }
  | { ok: false; why: 'refused'; code: string; path: string };
/** A theme file, or a bare document. */
export function readThemeFile(text: string): FileRead {
  if (text.length > FILE_MAX || bytesOf(text) > FILE_MAX) return { ok: false, why: 'size' };
  const raw = parsed(text.replace(/^\uFEFF/, ''));
  if (!raw) return { ok: false, why: 'kind' };
  const bare = raw.kind === undefined && isObj(raw.layout);
  if (!bare && raw.kind !== FILE_KIND) return { ok: false, why: 'kind' };
  if (!bare && raw.v !== 1) return { ok: false, why: typeof raw.v === 'number' && raw.v > 1 ? 'newer' : 'kind' };
  const document = bare ? raw : raw.document;
  if (!isObj(document)) return { ok: false, why: 'kind' };
  const read = documentOf(document);
  if (!read.ok) return madeNewer(document) ?{ ok: false, why: 'newer' } : { ok: false, why: 'refused', code: read.code, path: read.path };
  const name = themeName(bare ? document.name : raw.name) ?? themeName(document.name) ?? 'Theme';
  return { ok: true, name, place: isPlace(raw.place) ? raw.place : 'beside', read };
}
