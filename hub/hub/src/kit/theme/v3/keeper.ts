// keeper.ts: keeping a person's own themes in their account's vault: which key is written first, what happens when another
// device wrote meanwhile, and what is known after an answer that never came. The Hub (core/hubThemes.ts) and the `hoody`
// program hand in the vault; everything else is the same for both.
//
// - Every write is conditional on the version that was read. A theme is written before the list names it, and leaves the
//   list before its key is removed: whatever is cut off in between, no document is lost.
// - The list: a write another device overtook is made again on the new list (one change per entry, at most TRIES times).
//   A document is never written over that way: `changed`, and the person decides (their version can be kept as a copy).
// - A write without an answer is read back, never sent again: found there, it is done; otherwise `unknown`, with `again`,
//   which reads once more and only then goes on with what was never sent.
// - Nothing that is not deleted is ever removed to make room.
//
// Pure but for the vault, the clock and the random ids it is given.
import type { OwnConnection } from './connections';
import type { Place } from './draft';
import {
  broughtBack, bytesOf, deleted, documentOf, dropped, forgotten, GONE_MAX, goneFirst, idOfKey, KEPT_MAX, LIST_KEY, listed, listText, newThemeId, NO_LIST, readList, readTheme, recordText, renamed,
  roomFor, switched, themeKey, used, type Edit, type KeptList, type KeptTheme, type ListRead, type ThemeFacts, type ThemeRead, type Version,
} from './kept';
import type { Json } from './walk';

/** Why the vault did not do it. `changed`: the condition did not hold, nothing written. `room`: the vault is full.
 *  `right`: this session may not. `unknown`: sent, no answer. `failed`: anything else, nothing written. */
export type VaultWhy = 'changed' | 'room' | 'right' | 'unknown' | 'failed';
export class VaultTrouble extends Error {
  constructor(readonly why: VaultWhy, readonly error?: unknown) {
    super(`vault: ${why}`);
  }
}
export interface Stored { readonly value: string; readonly etag: string | null }
/** The Global part of the account's vault. Every method rejects with a VaultTrouble. */
export interface VaultPort {
  /** null: no such key. */
  read(key: string): Promise<Stored | null>;
  /** `on`: the version it replaces; null: only when the key is not there. */
  write(key: string, value: string, on: string | null): Promise<void>;
  /** A key that is not there counts as removed. */
  remove(key: string): Promise<void>;
  names(): Promise<readonly string[]>;
}

/** `full`: no room in the 96 KB. `many`: KEPT_MAX themes. `gone`: deleted elsewhere. `name`: none, or taken. `newer`: made
 *  by a newer Hoody, never written over. `broken`: it cannot be read. `unlisted`: the theme is stored, the list is not. */
export type KeepWhy = VaultWhy | 'full' | 'many' | 'gone' | 'name' | 'newer' | 'broken' | 'unlisted';
/** `list`: null when only the theme's own key was written. `undo`: the version before it is kept. */
export type Kept =
  | { readonly ok: true; readonly id: string; readonly list: KeptList | null; readonly undo: boolean }
  | { readonly ok: false; readonly why: KeepWhy; readonly id?: string; readonly error?: unknown; readonly again?: () => Promise<Kept> };
export type Listed = { readonly ok: true; readonly list: KeptList } | { readonly ok: false; readonly why: KeepWhy; readonly error?: unknown; readonly again?: () => Promise<Listed> };
export type Opened = { readonly ok: true; readonly theme: KeptTheme; readonly etag: string | null; readonly newer: boolean } | { readonly ok: false; readonly why: KeepWhy; readonly text?: string; readonly error?: unknown };
export interface NewTheme extends Version { readonly name: string; readonly place: Place; readonly draft: boolean }

const TRIES = 3;
const troubleOf = (e: unknown): { why: VaultWhy; error?: unknown } => (e instanceof VaultTrouble ? { why: e.why, error: e.error } : { why: 'failed', error: e });

export interface KeeperDeps { readonly vault: VaultPort; readonly now?: () => number; readonly newId?: () => string }
export type Keeper = ReturnType<typeof createKeeper>;

export function createKeeper({ vault, now = Date.now, newId = newThemeId }: KeeperDeps) {
  /** The list as it stands. Rejects with a VaultTrouble when it cannot be read. */
  const readNow = async (): Promise<{ read: ListRead; etag: string | null; there: boolean }> => {
    const s = await vault.read(LIST_KEY);
    return { read: readList(s?.value ?? null), etag: s?.etag ?? null, there: s !== null };
  };

  /** Every theme key of the vault as list entries: for a first list, and for one that cannot be read. */
  async function found(skip: string | null): Promise<KeptList> {
    let list = NO_LIST;
    for (const id of (await vault.names()).map(idOfKey)) {
      if (id === null || id === skip) continue;
      const s = await vault.read(themeKey(id));
      const r: ThemeRead = s ? readTheme(s.value, id) : { k: 'broken' };
      if (r.k === 'broken') continue;
      const next = listed({ ...r.theme, bytes: bytesOf(s!.value) })(list);
      if (typeof next !== 'string') list = next;
    }
    return list;
  }

  /** One change of the list, on whatever the list is by then. */
  async function edit(change: Edit, o: { first?: string } = {}): Promise<Listed> {
    for (let n = 0; n < TRIES; n++) {
      try {
        const { read, etag, there } = await readNow();
        if (read.k === 'broken') return { ok: false, why: 'broken' };
        if (read.k === 'newer') return { ok: false, why: 'newer' };
        // Whatever is written first on a list that is not there: the themes the vault still holds come back on it. Without
        // that an empty list would stand, and they would stay hidden for good.
        const list = read.k === 'none' ? await found(o.first ?? null) : read.list;
        const next = change(list);
        if (typeof next === 'string') return { ok: false, why: next };
        if (there && listText(next) === listText(list)) return { ok: true, list };
        if (there && etag === null) return { ok: false, why: 'failed' };
        await vault.write(LIST_KEY, listText(next), etag);
        return { ok: true, list: next };
      } catch (e) {
        const t = troubleOf(e);
        if (t.why === 'changed') continue;
        if (t.why !== 'unknown') return { ok: false, ...t };
        const seen = await settled(change);
        return seen ?? { ok: false, ...t, again: async () => (await settled(change)) ?? { ok: false, ...t, again: () => edit(change, o) } };
      }
    }
    return { ok: false, why: 'changed' };
  }
  /** Whether the list has this change already: read only. */
  async function settled(change: Edit): Promise<Listed | null> {
    try {
      const { read, there } = await readNow();
      if (!there || read.k !== 'ok') return null;
      const next = change(read.list);
      return typeof next !== 'string' && listText(next) === listText(read.list) ? { ok: true, list: read.list } : null;
    } catch {
      return null;
    }
  }

  /** Puts a stored theme on the list, and takes those that made room for it out for good. */
  async function enter(f: ThemeFacts, bytes: number, drop: readonly string[], undo: boolean): Promise<Kept> {
    const put: Edit = (list) => {
      const next = listed({ ...f, bytes })(list);
      return typeof next === 'string' ? next : dropped(drop)(next);
    };
    const r = await edit(put, { first: f.id });
    if (r.ok) {
      await clear(drop, r.list);
      return { ok: true, id: f.id, list: r.list, undo };
    }
    if (r.why === 'gone' || r.why === 'many') return { ok: false, why: r.why, id: f.id };
    return { ok: false, why: 'unlisted', id: f.id, error: r.error, again: () => enter(f, bytes, drop, undo) };
  }
  /** Removes the keys of themes that left the list. One that fails stays behind unseen; it is only room. */
  async function clear(ids: readonly string[], list: KeptList): Promise<void> {
    for (const id of ids) if (!list.entries.some((e) => e.id === id)) await vault.remove(themeKey(id)).catch(() => undefined);
  }

  /** Writes a theme's key, then goes `on`. After an answer that never came it goes on only once the key holds the text. */
  async function put(id: string, text: string, on: string | null, next: () => Promise<Kept>): Promise<Kept> {
    try {
      await vault.write(themeKey(id), text, on);
    } catch (e) {
      const t = troubleOf(e);
      if (t.why !== 'unknown') return { ok: false, ...t, id };
      const look = async (): Promise<Kept> => {
        const s = await vault.read(themeKey(id)).catch(() => null);
        return s?.value === text ? next() : { ok: false, ...t, id, again: look };
      };
      return look();
    }
    return next();
  }

  async function create(t: NewTheme): Promise<Kept> {
    let list: KeptList;
    try {
      const { read } = await readNow();
      if (read.k === 'broken' || read.k === 'newer') return { ok: false, why: read.k };
      list = read.list;
    } catch (e) {
      return { ok: false, ...troubleOf(e) };
    }
    if (list.entries.filter((e) => e.gone === null).length >= KEPT_MAX) return { ok: false, why: 'many' };
    const f: ThemeFacts = { ...t, id: newId(), at: now(), everConnected: [] };
    const text = recordText(f, null);
    const room = roomFor(list, f.id, [bytesOf(text)]);
    if (!room) return { ok: false, why: 'full' };
    return put(f.id, text, null, () => enter(f, bytesOf(text), room.drop, false));
  }

  async function open(id: string): Promise<Opened> {
    try {
      const s = await vault.read(themeKey(id));
      if (!s) return { ok: false, why: 'gone' };
      const r = readTheme(s.value, id);
      return r.k === 'broken' ? { ok: false, why: 'broken', text: s.value } : { ok: true, theme: r.theme, etag: s.etag, newer: r.k === 'newer' };
    } catch (e) {
      return { ok: false, ...troubleOf(e) };
    }
  }

  /** Stores a new version over the one the person saw (`on`, from open()); that one becomes the way back. */
  async function change(on: Extract<Opened, { ok: true }>, to: Version & { readonly place?: Place }): Promise<Kept> {
    const { theme, etag } = on;
    if (on.newer) return { ok: false, why: 'newer', id: theme.id };
    if (etag === null) return { ok: false, why: 'failed', id: theme.id };
    let list: KeptList;
    try {
      const { read } = await readNow();
      if (read.k === 'broken' || read.k === 'newer') return { ok: false, why: read.k, id: theme.id };
      list = read.list;
    } catch (e) {
      return { ok: false, ...troubleOf(e), id: theme.id };
    }
    const entry = list.entries.find((e) => e.id === theme.id);
    if (entry && entry.gone !== null) return { ok: false, why: 'gone', id: theme.id };
    const f: ThemeFacts = {
      id: theme.id, name: entry?.name ?? theme.name, place: to.place ?? entry?.place ?? theme.place, draft: entry?.draft ?? theme.draft, at: now(),
      document: to.document, connections: to.connections, everConnected: theme.everConnected,
    };
    const whole = recordText(f, { at: theme.at, document: theme.document, connections: theme.connections }, theme.raw);
    const bare = recordText(f, null, theme.raw);
    const room = roomFor(list, f.id, [bytesOf(whole), bytesOf(bare)]);
    if (!room) return { ok: false, why: 'full', id: f.id };
    const text = room.size === 0 ? whole : bare;
    return put(f.id, text, etag, () => enter(f, bytesOf(text), room.drop, room.size === 0));
  }

  /** The last change back: the present version and the one before change places. */
  async function undo(id: string): Promise<Kept> {
    const o = await open(id);
    if (!o.ok) return { ok: false, why: o.why, id, error: o.error };
    return o.theme.before ? change(o, o.theme.before) : { ok: false, why: 'gone', id };
  }

  /** What stands behind one own entry. Another device's change of the same theme meanwhile is kept, as long as the entry
   *  still has the shape this was chosen for. */
  async function connect(id: string, own: string, to: OwnConnection | null): Promise<Kept> {
    for (let n = 0; n < TRIES; n++) {
      const o = await open(id);
      if (!o.ok) return { ok: false, why: o.why, id, error: o.error };
      if (o.newer) return { ok: false, why: 'newer', id };
      if (o.etag === null) return { ok: false, why: 'failed', id };
      const read = documentOf(o.theme.document);
      const entries = read.ok ? ((read.canonical as { own?: { id: string; shape: string }[] }).own ?? []) : [];
      if (to && !entries.some((e) => e.id === own && e.shape === to.shape)) return { ok: false, why: 'changed', id };
      const { [own]: _was, ...rest } = o.theme.connections;
      const f: ThemeFacts = { ...o.theme, connections: to ? { ...rest, [own]: to } : rest };
      const text = recordText(f, o.theme.before, o.theme.raw);
      const r = await put(id, text, o.etag, () => Promise.resolve({ ok: true, id, list: null, undo: o.theme.before !== null }));
      if (r.ok || r.why !== 'changed') return r;
    }
    return { ok: false, why: 'changed', id };
  }

  /** Deletes a theme: it can be brought back until its room is needed, or GONE_MAX others were deleted after it. */
  async function remove(id: string): Promise<Listed> {
    const at = now();
    let out: string[] = [];
    const r = await edit((list) => {
      const next = deleted(id, at)(list);
      if (typeof next === 'string') return next;
      const gone = goneFirst(next).filter((e) => e.id !== id);
      out = gone.slice(0, Math.max(0, gone.length + 1 - GONE_MAX)).map((e) => e.id);
      return dropped(out)(next);
    });
    if (r.ok) await clear(out, r.list);
    return r;
  }
  /** Takes a deleted theme out for good, or an entry whose document is not there. */
  async function removeForGood(id: string, o: { missing?: boolean } = {}): Promise<Listed> {
    const r = await edit(o.missing ? forgotten(id) : dropped([id]));
    if (r.ok) await clear([id], r.list);
    return r;
  }

  /** A new list from the themes the vault holds, over one that cannot be read. */
  async function repair(): Promise<Listed> {
    try {
      const { read, etag, there } = await readNow();
      if (read.k === 'newer') return { ok: false, why: 'newer' };
      if (read.k === 'ok') return { ok: true, list: read.list };
      if (there && etag === null) return { ok: false, why: 'failed' };
      const list = await found(null);
      await vault.write(LIST_KEY, listText(list), etag);
      return { ok: true, list };
    } catch (e) {
      return { ok: false, ...troubleOf(e) };
    }
  }

  return {
    read: async (): Promise<{ ok: true; read: ListRead } | { ok: false; why: VaultWhy; error?: unknown }> => {
      try {
        return { ok: true, read: (await readNow()).read };
      } catch (e) {
        return { ok: false, ...troubleOf(e) };
      }
    },
    open, create, change, undo, connect, remove, removeForGood, repair,
    rename: (id: string, name: string): Promise<Listed> => edit(renamed(id, name)),
    use: (id: string): Promise<Listed> => edit(used(id)),
    switchTo: (to: 'full' | 'simple'): Promise<Listed> => edit(switched(to)),
    bringBack: (id: string): Promise<Listed> => edit(broughtBack(id)),
  };
}

/** The text of a stored theme for a file when its document cannot be read: exactly what the vault holds. */
export const rawDocument = (o: Opened): Json | string => (o.ok ? o.theme.document : (o.text ?? ''));
