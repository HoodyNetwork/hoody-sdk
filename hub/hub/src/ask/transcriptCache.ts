// An encrypted, read-only preview of a complete transcript. The issue counter
// and conditional put share the same database across windows. Display time
// never breaks ties. A purge discards the counter's random lifetime as well.
import { previewOf, transcript, type Transcript } from './saved';
import { capture, hostEnv, onAuthPurge, onCryptForget, openBlob, sealBlob } from '@core';
import type { ConvBlock, ConvRef, FileView, StepView } from '@kit/agent/source';
import { scrubSecrets } from './code';

/** The slot key the seal binds (it is not a storage key: the rows live in IndexedDB, never in localStorage). */
export const CACHE_SLOT = 'hub_chat_transcript_v1';
export const CACHE_MAX = 20;
export const CACHE_BYTES = 512 * 1024;
const DB = 'hoody-hub-chats';
const STORE = 'transcripts';

/** `env` null or GONE: an empty row (no copy as of `at`; GONE: the chat was deleted, no copy ever again). */
export interface CacheRow { readonly id: string; readonly uid: string; readonly at: number; readonly env: unknown; issue?: number; sealedIssue?: number; lifetime?: string; legacy?: unknown }
/** A row's address and time; `empty` for an empty row. */
export interface CacheAddr { id: string; uid: string; at: number; empty: boolean; gone?: boolean; issue?: number }
/** The rows' store: IndexedDB here, a map in tests. Every method rejects when the store cannot answer. */
interface Order { issue: number; lifetime: string }
export interface CacheStore {
  reserve?(uid: string): Promise<Order>;
  managesCapacity?: boolean;
  removeEarlier?(id: string): Promise<boolean>;
  purge?(uid: string): Promise<void>;
  discard?(id: string, order: Order): Promise<void>;
  get(id: string): Promise<CacheRow | null>;
  /** Stores the row, unless keepsNewer refuses it over the stored row of its id: read and written in one read-write
   *  transaction, so an older copy another tab sealed slowly never lands over a newer one or over the chat's deletion. True
   *  when it was stored. */
  put(row: CacheRow): Promise<boolean>;
  /** Every row's address (no envelope). */
  list(): Promise<CacheAddr[]>;
  del(ids: readonly string[]): Promise<void>;
  clear(): Promise<void>;
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error || new Error('IDB_FAILED'));
  });
}

/** The IndexedDB store over `factory` (none: every call answers IDB_UNAVAILABLE). The connection opens on first use and
 *  again after a failure or a version change. No default argument: a default would read the global even when a caller
 *  passes undefined on purpose (the terminal), so the caller always names the factory. */
export function idbCacheStore(factory: IDBFactory | undefined): CacheStore {
  let conn: Promise<IDBDatabase> | null = null;
  const db = (): Promise<IDBDatabase> => {
    if (!factory) return Promise.reject(new Error('IDB_UNAVAILABLE'));
    if (!conn) {
      conn = new Promise<IDBDatabase>((resolve, reject) => {
        let o: IDBOpenDBRequest;
        try { o = factory.open(DB, 1); } catch (e) { reject(e); return; }
        o.onupgradeneeded = () => { if (!o.result.objectStoreNames.contains(STORE)) o.result.createObjectStore(STORE, { keyPath: 'id' }); };
        o.onsuccess = () => {
          const d = o.result;
          d.onversionchange = () => { d.close(); conn = null; };
          d.onclose = () => { conn = null; };
          resolve(d);
        };
        o.onerror = () => reject(o.error || new Error('IDB_FAILED'));
        o.onblocked = () => reject(new Error('IDB_BLOCKED'));
      });
      conn.catch(() => { conn = null; });
    }
    return conn;
  };
  const tx = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => Promise<T>): Promise<T> => {
    const t = (await db()).transaction([STORE], mode);
    const done = new Promise<void>((resolve, reject) => { t.oncomplete = () => resolve(); t.onabort = t.onerror = () => reject(t.error || new Error('IDB_FAILED')); });
    done.catch(() => {});
    let out: T;
    try { out = await fn(t.objectStore(STORE)); } catch (e) { try { t.abort(); } catch { /* already finished */ } throw e; }
    await done;
    return out;
  };
  const key = (uid: string) => uid + '\norder';
  const index = (uid: string) => uid + '\npreviews';
  return {
    managesCapacity: true,
    removeEarlier: id => tx('readwrite', async s => {
      const row = rowOf(await req(s.get(id)));
      if (!row || row.env === GONE) return false;
      if (row.issue) await req(s.put({ ...row, legacy: undefined }));
      else await req(s.delete(id));
      return true;
    }),
    purge: uid => tx('readwrite', async s => {
      await req(s.delete(key(uid)));
      for (const id of await req(s.getAllKeys())) {
        if (typeof id === 'string' && id.startsWith(uid + '\n')) await req(s.delete(id));
      }
    }),
    discard: (id, order) => tx('readwrite', async s => {
      const row = rowOf(await req(s.get(id)));
      if (row?.issue === order.issue && row.lifetime === order.lifetime && row.env !== GONE) await req(s.delete(id));
    }),
    reserve: uid => tx('readwrite', async s => {
      const id = key(uid);
      const prev = await req(s.get(id)) as Order | undefined;
      const next = { issue: (prev?.issue ?? 0) + 1, lifetime: prev?.lifetime ?? crypto.randomUUID() };
      await req(s.put({ id, ...next }));
      return next;
    }),
    get: (id) => tx('readonly', async (s) => rowOf(await req(s.get(id)))),
    put: row => tx('readwrite', async s => {
      const cur = rowOf(await req(s.get(row.id)));
      if (!keepsNewer(cur, row)) return false;
      // Deletion covers the same computer under a previous display name,
      // even when a delayed seal for that name has yet to create its row.
      const deleted = deletionKey(row);
      if (deleted) {
        if (row.env === GONE) await req(s.put({ id: deleted }));
        else if (await req(s.get(deleted))) return false;
      }
      if (row.issue) {
        const counter = await req(s.get(key(row.uid))) as Order | undefined;
        if (!counter || counter.lifetime !== row.lifetime) return false;
        // An old rendered copy can contain the only record of a local reply.
        const legacy = cur?.legacy ?? (cur && !cur.issue && !isEmpty(cur.env) ? cur.env : undefined);
        if (legacy) row = { ...row, legacy };
      }
      await req(s.put(row));
      // Bootstrap once for existing databases. Thereafter read at most
      // twenty addresses and fetch an envelope only when evicting it.
      const id = index(row.uid);
      if (!row.issue) {
        await req(s.delete(id));
        return true;
      }
      const catalog = await req(s.get(id)) as { entries: CacheAddr[] } | undefined;
      const entries = catalog?.entries ?? ((await req(s.getAll())) as unknown[]).map(rowOf)
        .filter((r): r is CacheRow => !!r && r.uid === row.uid && !isEmpty(r.env)).map(addrOf);
      const rows = entries.filter(r => r.id !== row.id);
      if (!isEmpty(row.env)) rows.push(addrOf(row));
      rows.sort((a, b) => (b.issue ?? 0) - (a.issue ?? 0) || b.at - a.at);
      for (const over of rows.slice(CACHE_MAX)) {
        const old = rowOf(await req(s.get(over.id)));
        if (old && !isEmpty(old.env))
          await req(s.put({ ...old, env: null, issue: old.issue ?? row.issue, lifetime: row.lifetime }));
      }
      await req(s.put({ id, entries: rows.slice(0, CACHE_MAX) }));
      return !rows.slice(CACHE_MAX).some(old => old.id === row.id);
    }),
    list: () => tx('readonly', async (s) => ((await req(s.getAll())) as unknown[]).map(rowOf).filter((r): r is CacheRow => r !== null).map(addrOf)),
    del: ids => tx('readwrite', async s => {
      for (const id of ids) {
        await req(s.delete(id));
      }
    }),
    clear: () => tx('readwrite', async (s) => { await req(s.clear()); }),
  };
}

/** The envelope of a deleted chat's row. */
export const GONE = 'gone';
const isEmpty = (env: unknown): boolean => env === null || env === GONE;
/** Whether `row` may replace `cur` (the stored row of its id): a deletion (GONE) always does (a deleted chat's id never comes
 *  back, so a copy stamped after the delete is still the deleted chat's); nothing else replaces the same account's deleted chat,
 *  nor the same account's newer row, nor its empty row of the same time with a copy. */
export function keepsNewer(cur: CacheRow | null, row: CacheRow): boolean {
  if (!cur || cur.uid !== row.uid) return true;
  if (row.env === GONE) return true;
  if (cur.env === GONE) return false;
  if (cur.issue || row.issue) return (cur.issue ?? 0) < (row.issue ?? 0);
  return cur.at < row.at || (cur.at === row.at && !(cur.env === null && row.env !== null));
}
/** Extracts cache metadata without exposing the encrypted body. */
export const addrOf = (r: CacheRow): CacheAddr => ({ id: r.id, uid: r.uid, at: r.at, empty: isEmpty(r.env), ...(r.env === GONE ? { gone: true } : {}), ...(r.issue ? { issue: r.issue } : {}) });

function rowOf(v: unknown): CacheRow | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Partial<CacheRow>;
  return typeof r.id === 'string' && typeof r.uid === 'string' && typeof r.at === 'number' && Number.isFinite(r.at) ? { id: r.id, uid: r.uid, at: r.at, env: r.env, issue: r.issue, sealedIssue: r.sealedIssue, lifetime: r.lifetime, legacy: r.legacy } : null;
}

let store: CacheStore | null = null;
// IndexedDB only on a browser page; a terminal Hub keeps no transcript cache (the store answers unavailable, reads go to
// the agent) and never reads the global.
const theStore = (): CacheStore => (store ??= idbCacheStore(hostEnv().browserPage === true ? globalThis.indexedDB : undefined));
/** Moves at every purge: a write accepted before one (even one still queued behind others) stores nothing that stays. */
let purges = 0;
/** Moves for one chat when it is deleted (forgetCached): a write of it accepted before then stores nothing. */
const forgets = new Map<string, number>();
/** The computer a handle names, as far as the handle says it: its id's last four (the handle's name part follows renames). */
const tailOf = (handle: string): string => handle.slice(handle.lastIndexOf('.') + 1);
/** One chat: its computer (tailOf), realm and id. */
const chatOf = (r: ConvRef): string => JSON.stringify([tailOf(r.computer), r.realm, r.sid]);
function deletionKey(row: CacheRow): string | null {
  if (!row.id.startsWith(row.uid + '\n')) return null;
  try {
    const [computer, realm, sid] = JSON.parse(row.id.slice(row.uid.length + 1)) as unknown[];
    if (typeof computer === 'string' && typeof realm === 'string' && typeof sid === 'string')
      return row.uid + '\ndeleted:' + chatOf({ computer, realm, sid });
  } catch { return null; }
  return null;
}
const forgotten = (r: ConvRef): number => forgets.get(chatOf(r)) ?? 0;

/** The account core shows now ('' when none). */
function shown(): string {
  try { const a = capture().account; return a == null ? '' : String(a); } catch { return ''; }
}
const partOf = (r: ConvRef): string => JSON.stringify([r.computer, r.realm, r.sid]);
const idOf = (uid: string, r: ConvRef): string => uid + '\n' + partOf(r);

const quiet = (p: Promise<unknown>): void => { p.catch(() => {}); };
function purgeAll(): void { purges++; quiet(theStore().clear()); }
function purgeAccount(uid: string): void {
  purges++;
  const db = theStore();
  if (db.purge) return quiet(db.purge(uid));
  quiet(theStore().list().then((rows) => theStore().del(rows.filter((r) => r.uid === uid).map((r) => r.id))));
}
onAuthPurge(() => purgeAll());
onCryptForget((uid) => purgeAccount(uid));

/** Removes every row of another account than `uid` (an account switch); true when the store answered. */
async function dropOthers(uid: string): Promise<CacheAddr[] | null> {
  const rows = await theStore().list();
  if (shown() !== uid) return null;
  await dropAccounts(rows, uid);
  return rows.filter((r) => r.uid === uid);
}

async function dropAccounts(rows: CacheAddr[], uid: string): Promise<void> {
  const db = theStore();
  const others = rows.filter(r => r.uid !== uid);
  if (!others.length || shown() !== uid) return;
  if (!db.purge) return db.del(others.map(r => r.id));
  await Promise.all([...new Set(others.map(r => r.uid))].map(other => db.purge!(other)));
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const optStr = (v: unknown): boolean => v === undefined || typeof v === 'string';
type DecidedKind = Extract<ConvBlock, { k: 'decided' }>['d']['kind'];
const DECIDED = new Set<string>(['once', 'session', 'deny', 'answered', 'declined', 'elsewhere', 'notUsed', 'ended'] satisfies DecidedKind[]);
const STEP = new Set<string>(['ok', 'failed', 'unknown', 'notDone', 'notDecided']);
/** A stored step row (never one still running), or null. What it says (the step's words, why it failed) is shown with its keys
 *  hidden, as the source hides them, whatever the stored copy holds. */
function stepOf(v: unknown): StepView | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  if (!isStr(r.id) || !isStr(r.verb) || !STEP.has(r.state as string) || !optStr(r.summary) || !optStr(r.time) || !optStr(r.note)) return null;
  return { id: r.id, state: r.state as StepView['state'], verb: r.verb, ...(isStr(r.summary) ? { summary: scrubSecrets(r.summary) } : {}), ...(isStr(r.time) ? { time: r.time } : {}), ...(isStr(r.note) ? { note: scrubSecrets(r.note) } : {}) };
}
/** A stored block as the view draws it, or null: a copy holding one that is not is shown not at all. */
function blockOf(v: unknown): ConvBlock | null {
  if (!v || typeof v !== 'object') return null;
  const b = v as Record<string, unknown>;
  if (!isStr(b.key)) return null;
  switch (b.k) {
    case 'user': {
      if (!isStr(b.text) || typeof b.at !== 'number') return null;
      const n = b.note as Record<string, unknown> | undefined;
      if (n !== undefined && (!n || typeof n !== 'object' || !isStr(n.text) || !(n.bad === undefined || n.bad === true))) return null;
      let files: FileView[] | undefined;
      if (b.files !== undefined) {
        if (!Array.isArray(b.files)) return null;
        files = [];
        for (const v of b.files as unknown[]) {
          const x = v as Record<string, unknown> | null;
          if (!x || typeof x !== 'object' || !isStr(x.id) || !(x.kind === 'image' || x.kind === 'text') || !isStr(x.name) || !optStr(x.meta)) return null;
          files.push({ id: x.id, kind: x.kind, name: x.name, ...(isStr(x.meta) ? { meta: x.meta } : {}) });
        }
      }
      return { k: 'user', key: b.key, text: b.text, at: b.at, ...(files ? { files } : {}), ...(n ? { note: { text: n.text as string, ...(n.bad ? { bad: true } : {}) } } : {}) };
    }
    case 'reply': return isStr(b.text) && typeof b.final === 'boolean' && (b.cost === null || typeof b.cost === 'number') && (b.at === null || typeof b.at === 'number')
      ? { k: 'reply', key: b.key, text: b.text, streaming: false, final: b.final, cost: b.cost as number | null, at: b.at as number | null, ...(isStr(b.cut) ? { cut: b.cut } : {}) } : null;
    case 'steps': {
      if (!(b.state === 'ok' || b.state === 'failed' || b.state === 'unknown' || b.state === 'notDone' || b.state === 'notDecided') || !isStr(b.label) || !Array.isArray(b.rows)) return null;
      const rows: StepView[] = [];
      for (const r of b.rows as unknown[]) { const x = stepOf(r); if (!x) return null; rows.push(x); }
      return { k: 'steps', key: b.key, label: b.label, state: b.state, rows };
    }
    case 'decided': {
      const d = b.d as Record<string, unknown> | null;
      return d && typeof d === 'object' && DECIDED.has(d.kind as string) && isStr(d.tool) && isStr(d.text) && optStr(d.answer) && (d.typed === undefined || d.typed === true)
        && (d.more === undefined || (Number.isSafeInteger(d.more) && (d.more as number) > 0))
        ? { k: 'decided', key: b.key, d: { kind: d.kind as DecidedKind, tool: d.tool, text: d.text, ...(isStr(d.answer) ? { answer: d.answer } : {}), ...(d.typed ? { typed: true as const } : {}), ...(d.more !== undefined ? { more: d.more as number } : {}) } } : null;
    }
    case 'summary': return isStr(b.text) ? { k: 'summary', key: b.key, text: b.text } : null;
    case 'line': return isStr(b.text) && (b.tone === 'muted' || b.tone === 'bad' || b.tone === 'info') ? { k: 'line', key: b.key, text: b.text, tone: b.tone } : null;
    default: return null;
  }
}

export interface Cached {
  blocks: ConvBlock[];
  at: number;
  transcript?: Transcript;
  legacy?: ConvBlock[];
}

async function legacyBlocks(uid: string, ref: ConvRef, env: unknown): Promise<ConvBlock[]> {
  const text = await openBlob(uid, CACHE_SLOT, partOf(ref), env);
  if (!text) return [];
  const doc = JSON.parse(text) as { v?: number; blocks?: unknown[]; at?: number };
  if (doc.v !== 1 || typeof doc.at !== 'number' || !Array.isArray(doc.blocks)) return [];
  const blocks = doc.blocks.map(blockOf);
  return blocks.every((b): b is ConvBlock => !!b) ? blocks : [];
}

/** Removes the cached entry if it still predates the supplied version. */
export async function removeEarlier(ref: ConvRef): Promise<boolean> {
  const db = theStore(), uid = shown();
  if (!uid || !db.removeEarlier) return false;
  return step(db.removeEarlier(idOf(uid, ref))).catch(() => false);
}

/** Reads a cached transcript preview for one conversation. */
export async function readCached(ref: ConvRef): Promise<Cached | null> {
  const uid = shown(), pg = purges, fg = forgotten(ref);
  if (!uid) return null;
  try {
    await dropOthers(uid);
    const id = idOf(uid, ref);
    for (let i = 0; i < 3; i++) {
      const row = await theStore().get(id);
      if (!row || row.uid !== uid || row.env === GONE) return null;
      const legacy = row.legacy ? await legacyBlocks(uid, ref, row.legacy).catch(() => []) : [];
      const blocks = !row.issue && row.env ? await legacyBlocks(uid, ref, row.env) : [];
      let body: Transcript | null = null;
      if (row.issue && row.env) {
        const text = await openBlob(uid, CACHE_SLOT, partOf(ref), row.env);
        if (!text) return null;
        const doc = JSON.parse(text) as { v?: number; transcript?: unknown; issue?: number };
        if (doc.v === 2 && doc.issue === (row.sealedIssue ?? row.issue)) body = transcript(doc.transcript, ref.sid);
      }
      const latest = await theStore().get(id);
      if (!latest || shown() !== uid || pg !== purges || fg !== forgotten(ref)) return null;
      if (!!latest.legacy !== !!row.legacy || latest.issue !== row.issue || latest.lifetime !== row.lifetime || latest.at !== row.at ||
          latest.env === GONE || isEmpty(latest.env) !== isEmpty(row.env)) continue;
      if (!body && !blocks.length && !legacy.length) return null;
      return { at: row.at, blocks, ...(body ? { transcript: body } : {}), ...(legacy.length ? { legacy } : {}) };
    }
  } catch { return null; }
  return null;
}

/** Identifies the account that owns the cache entry. */
export function cacheAccount(): string { return shown(); }

/** One write at a time, in the order asked (the cap is judged on what the earlier writes left; an older copy never lands after
 *  a newer one). Every step that can wait long (the seal, behind the account's crypt lock in another tab; a store call, behind
 *  another tab's transaction) is bounded (STEP_WAIT_MS): a write whose step does not answer in time ends there and starts no
 *  later step, so one stuck write never holds the rest. A step it had already started may still finish: IndexedDB runs
 *  overlapping read-write transactions in the order they were made, so it lands before any later write's, never after. */
let writing: Promise<unknown> = Promise.resolve();
let stepWaitMs = 10_000;
let seal: typeof sealBlob = sealBlob;
const enc = new TextEncoder();

class Stuck extends Error {}
/** `p`'s answer within the step wait; Stuck otherwise (the write ends, its late answer is dropped). */
function step<T>(p: Promise<T>, wait = stepWaitMs): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Stuck()), wait); })]).finally(() => clearTimeout(timer));
}

/** The purge and delete generations of a chat now: what a write accepted now is bound to. */
export interface CacheStamp { readonly pg: number; readonly fg: number }
/** Captures purge and forget generations for an asynchronous cache operation. */
export const cacheStamp = (ref: ConvRef): CacheStamp => ({ pg: purges, fg: forgotten(ref) });

/** Allocated at read issue, before any transport wait. */
export interface Publication {
  ref: ConvRef;
  uid: string;
  stamp: CacheStamp;
  order: Promise<Order | null>;
  readonly ordered?: boolean;
}
let localOrder = 0;
/** Reserves the ordering position of a transcript write. */
export function reservePublication(uid: string, ref: ConvRef): Publication | undefined {
  if (!uid || uid !== shown()) return;
  const db = theStore();
  let ordered = false;
  const started = db.reserve ? db.reserve(uid) : Promise.resolve({ issue: ++localOrder, lifetime: 'memory' });
  // Only completion of the reservation transaction establishes issue order.
  const order = step(started.then(value => { ordered = true; return value; }), Math.min(1000, stepWaitMs)).catch(() => null);
  return { uid, ref, order, stamp: cacheStamp(ref), get ordered() { return ordered; } };
}

// Reuse the previous invalidation only across consecutive tickets in the
// same database lifetime. An intervening tab could have installed a copy.
const oversized = new WeakMap<Transcript, Order>();
/** Publishes a checked transcript if its reservation still applies. */
export function publishTranscript(p: Publication, body: Transcript | null): void {
  const at = Date.now();
  quiet(p.order.then(async order => {
    if (!order || p.uid !== shown() || p.stamp.pg !== purges || p.stamp.fg !== forgotten(p.ref)) return;
    const prev = body && oversized.get(body);
    if (prev && prev.lifetime === order.lifetime && prev.issue + 1 === order.issue) {
      oversized.set(body!, order);
      return;
    }
    const text = body?.messages.length ? JSON.stringify({ v: 2, issue: order.issue, transcript: previewOf(body) }) : '';
    await storeDocument(p.ref, text, at, p.uid, p.stamp, order);
    if (body && enc.encode(text).length > CACHE_BYTES) {
      const row = await step(theStore().get(idOf(p.uid, p.ref)));
      if (row?.env === null && row.issue === order.issue && row.lifetime === order.lifetime) oversized.set(body, order);
    }
  }));
}

// The transaction layer also accepts a previously sealed document's format
// for migration tests. The sole publisher above passes a transcript.
export function storeDocument(ref: ConvRef, text: string, now: number, uid: string, stamp: CacheStamp, order?: Order): Promise<boolean> {
  const run = writing.then(() => writeOne(ref, text, now, uid, stamp, order)).catch(() => false);
  writing = run;
  return run;
}

/** The chat was deleted (a confirmed hard delete): its copy goes for the shown account and a write of it seen before now stores
 *  nothing that stays: this page's (queued, sealing or storing: the generation) and another tab's (the empty row at the chat's
 *  address refuses every older copy in the put's own transaction). Only this computer's copies go (the chat's address, and its
 *  copies under an earlier name of the computer: the same id tail); a chat of the same id on another computer keeps its copy.
 *  Resolves true when the store answered. */
export function forgetCached(ref: ConvRef, at = Date.now(), account?: string): Promise<boolean> {
  const chat = chatOf(ref);
  forgets.set(chat, (forgets.get(chat) ?? 0) + 1);
  // `account`: the account the delete was sent under. Its copy goes even when another account is shown by the time the answer
  // lands (only a delete marker is written for it, never content); without it, the account shown.
  const uid = account ?? shown();
  const pinned = account !== undefined;
  // A purge (sign-out, Forget on this browser) or another account shown since the delete: nothing of this account is written
  // after it, not even the deleted chat's address (every purge removes every row it covers).
  const pg = purges;
  const gone = (): boolean => purges !== pg || (!pinned && shown() !== uid);
  const drop = async (): Promise<boolean> => {
    if (!uid || gone()) return false;
    await step(theStore().put({ id: idOf(uid, ref), uid, at, env: GONE }));
    if (gone()) { await step(theStore().del([idOf(uid, ref)])); return false; }
    const rows = await step(theStore().list());
    const ids = rows.filter((r) => r.uid === uid && !r.gone && r.id !== idOf(uid, ref) && r.id.startsWith(uid + '\n')).filter((r) => {
      try {
        const [computer, realm, sid] = JSON.parse(r.id.slice(uid.length + 1)) as unknown[];
        return typeof computer === 'string' && tailOf(computer) === tailOf(ref.computer) && realm === ref.realm && sid === ref.sid;
      } catch { return false; }
    }).map((r) => r.id);
    if (ids.length) await step(theStore().del(ids));
    return true;
  };
  // At once (a read of the copy right after the delete finds none), and again after the writes queued before it (one that stored
  // before its generation check removes its row itself; this is the belt to that).
  const now = drop().catch(() => false);
  const run = writing.then(() => drop()).catch(() => false);
  writing = run;
  return Promise.all([now, run]).then(([a, b]) => a && b);
}

/** True only when the copy was stored. */
async function writeOne(ref: ConvRef, text: string, now: number, expect: string, gen: CacheStamp, order?: Order): Promise<boolean> {
  const uid = shown();
  const pg = gen.pg, id = idOf(uid, ref);
  const overtaken = () => purges !== pg || forgotten(ref) !== gen.fg;
  if (!uid || uid !== expect || overtaken()) return false;
  try {
    const all = order && theStore().managesCapacity ? [] : await step(theStore().list());
    if (overtaken() || shown() !== uid) return false;
    await step(dropAccounts(all, uid));
    const db = theStore();
    const discard = () => step(order && db.discard ? db.discard(id, order) : db.del([id]));
    // The cap is on the encoded plaintext's bytes (UTF-8), not its UTF-16 length.
    // No copy kept: an empty row of this view's time replaces an older copy, never a newer one (another tab's).
    if (!text || enc.encode(text).length > CACHE_BYTES) {
      // Only while nothing overtook it (a purge, another account, the chat's delete), and gone again if a purge ran meanwhile.
      if (overtaken() || shown() !== uid) return false;
      if ((await step(theStore().put({ id, uid, ...order, at: now, env: null }))) && (purges !== pg || shown() !== uid)) await discard();
      return false;
    }
    // The latest order must still advance even for identical content. An
    // intervening, slower tab can otherwise overwrite an unchanged read.
    if (order) {
      const current = await step(db.get(id));
      if (current?.issue && current.lifetime === order.lifetime && current.issue < order.issue && !isEmpty(current.env)) {
        const old = await step(openBlob(uid, CACHE_SLOT, partOf(ref), current.env)).catch(() => null);
        const sealedIssue = current.sealedIssue ?? current.issue;
        const next = JSON.parse(text) as { v: number; issue: number };
        const same = next.v === 2 && next.issue === order.issue && old === JSON.stringify({ ...next, issue: sealedIssue });
        if (same && shown() === uid && !overtaken()) {
          const ok = await step(db.put({ id, uid, ...order, sealedIssue, at: now, env: current.env }));
          if (ok && (purges !== pg || shown() !== uid)) { await discard(); return false; }
          return ok && !overtaken();
        }
      }
    }
    if (shown() !== uid || overtaken()) return false;
    const sealed = await step(seal(CACHE_SLOT, partOf(ref), text));
    if (!sealed || sealed.uid !== uid || shown() !== uid || overtaken()) return false;
    // Refused: the store holds a later view of the chat, or its deletion (another tab's): this one is not kept.
    if (!(await step(theStore().put({ id, uid, ...order, at: now, env: sealed.env })))) return false;
    // A purge (or another account) that ran while this was stored: the row goes again. The chat's delete instead replaces it
    // with its deleted row (forgetCached; GONE always wins the put), so its row is left for that: deleting here could remove
    // the deletion itself.
    if (purges !== pg || shown() !== uid) { await discard(); return false; }
    if (overtaken()) return false;
    if (order && db.managesCapacity) return true;
    // The cap, on the store as it is after the put (another tab may have written meanwhile); when that listing does not answer in
    // time or fails, on the listing this write began with plus this row (writes of this page are serial), so the eviction is never skipped.
    // Newest first by write time (this write first among equals); everything past CACHE_MAX goes, this one too when it is the
    // oldest (a clock that went back). An issued delete runs even if it answers late (the step only stops waiting).
    const fresh = await step(theStore().list()).catch(() => null);
    const rows = fresh ? fresh.filter((r) => r.uid === uid) : [...all.filter((r) => r.uid === uid && r.id !== id), { id, uid, at: now, empty: false }];
    const newest = (a: CacheAddr, b: CacheAddr) => (b.issue ?? 0) - (a.issue ?? 0) || b.at - a.at || (a.id === id ? -1 : b.id === id ? 1 : 0);
    // Copies and empty rows are capped apart: an empty row never takes a copy's place, and the oldest empty ones go.
    const over = [...rows.filter((r) => !r.empty).sort(newest).slice(CACHE_MAX), ...rows.filter((r) => r.empty && !r.gone && !r.issue).sort(newest).slice(CACHE_MAX)].map((r) => r.id);
    if (over.length) {
      if (order) {
        // Leave the issue number behind so a slow writer cannot revive an evicted preview.
        for (const key of over) {
          const old = await step(theStore().get(key));
          if (old && old.env !== GONE && (old.issue ?? 0) < order.issue)
            await step(theStore().put({ id: key, uid, ...order, at: now, env: null }));
        }
      } else await step(theStore().del(over));
    }
    return !over.includes(id);
  } catch { return false; }
}

/** Tests: how long one step may take, and the seal itself (null: the real one). */
export async function cacheIdleForTests(): Promise<void> {
  await Promise.resolve();
  await writing;
}

/** Substitutes the sealing operation for a cache test. */
export function setSealForTests(ms: number, fn: typeof sealBlob | null = null): void { stepWaitMs = ms; seal = fn ?? sealBlob; }

/** Tests: the rows' store (null: IndexedDB again). */
export function setCacheStoreForTests(s: CacheStore | null): void { store = s; purges++; }
