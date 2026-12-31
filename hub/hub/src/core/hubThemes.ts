// hubThemes.ts: the person's own themes and dashboards of the account this page shows: the vault's side of the keeper
// (kit/theme/v3/keeper.ts, which holds the rules), and what is known of them now.
//
// - startHubThemes() (the shell, once, only with __HUB_DESIGNER__ on) reads one key when an account is shown, and again
//   on focus and online, at least READ_GAP_MS apart. No list there: nothing more is asked and nothing more is loaded, so
//   a person without a theme pays one small request and never the document reader.
// - Always the Global part of the vault, whatever realm the page shows. A token session without the vault's right asks
//   nothing (`right`).
// - An answer belongs to the account it was asked for: when another is shown by then it is dropped.
// - A change runs alone, one after the other; its answer's list is the one shown from then on.
// - The keeper reads an unknown outcome back itself, so core shows no pending notice for these calls.
import { useSyncExternalStore } from 'react';
import type { Keeper, Kept, Listed, NewTheme, Opened, VaultPort, VaultWhy } from '../kit/theme/v3/keeper';
import type { KeptList } from '../kit/theme/v3/kept';
import type { OwnConnection } from '../kit/theme/v3/connections';
import type * as KeeperModule from '../kit/theme/v3/keeper';
import { api, type HubError } from './api';
import { alive, capture, loggingOut, shownId, subscribe, type Ctx } from './ctx';
import { hostEnv } from './host-env';
import { onTeardown, vaultKeyPutRoute, vaultKeyRemoveRoute, vaultKeyRoute, vaultNamesRoute, type VaultKeyAnswer } from './realm';
import { can } from './token';

export const READ_GAP_MS = 60_000;
const LIST_KEY = 'hoody.hub-themes';
const WAIT_MS = 15_000;

/** `idle`: not asked yet. `none`: the account has no list. `ready`: `list` is what it holds. `newer`: the same, made by a
 *  newer Hoody and read-only here. `broken`: its list cannot be read (repair). `right`: this session may not read the
 *  vault. `failed`: not reached; `list` is then the last one known, or null. */
export type HubThemesState = {
  readonly s: 'idle' | 'none' | 'ready' | 'newer' | 'broken' | 'right' | 'failed';
  readonly list: KeptList | null;
  /** A change is on its way. */
  readonly busy: boolean;
  readonly error?: unknown;
};
const IDLE: HubThemesState = Object.freeze({ s: 'idle', list: null, busy: false });
let state = IDLE;
const listeners = new Set<() => void>();
function set(next: Partial<HubThemesState>): void {
  state = Object.freeze({ ...state, error: undefined, ...next });
  for (const l of [...listeners]) l();
}
export const hubThemes = (): HubThemesState => state;
export function onHubThemes(l: () => void): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}
export const useHubThemes = (): HubThemesState => useSyncExternalStore(onHubThemes, hubThemes, () => IDLE);

// ---------------------------------------------------------------- the vault

/** Why a vault call failed, in one word. Also for the kept SSH servers (sshServers.ts). */
export function vaultWhy(e: unknown): VaultWhy {
  const x = (e && typeof e === 'object' ? e : {}) as HubError;
  if (x.status === 412) return 'changed';
  if (x.code === 'VAULT_LIMIT_EXCEEDED') return 'room';
  if (x.kind === 'pending' || x.pending) return 'unknown';
  if (x.kind === 'not_sent' || x.notSent) return x.code === 'TOKEN_LACKS' ? 'right' : 'failed';
  if (x.stale || (typeof x.status === 'number' && x.status >= 500)) return 'unknown';
  return x.status === 403 ? 'right' : 'failed';
}

/** The keys as the context's account reads and writes them. `load`: the keeper's module, for its error class. */
function portOf(ctx: Ctx, load: typeof KeeperModule): VaultPort {
  const asked = <T>(p: Promise<T>): Promise<T> => p.catch((e: unknown) => { throw new load.VaultTrouble(vaultWhy(e), e); });
  const dropValue = (r: unknown): void => { const d = (r as VaultKeyAnswer | null)?.data; if (d && typeof d === 'object' && 'value' in d) d.value = null; };
  return {
    read: (key) => asked(readVaultKey(ctx, key)),
    write: (key, value, on) => asked(api(vaultKeyPutRoute, { params: { key }, body: { value }, ctx, scrub: dropValue, timeoutMs: WAIT_MS, recovers: true, ...(on === null ? { ifNoneMatch: '*' as const } : { ifMatch: on }) }).then(() => undefined)),
    remove: (key) => asked(api(vaultKeyRemoveRoute, { params: { key }, ctx, timeoutMs: WAIT_MS, recovers: true }).then(() => undefined, (e: HubError) => { if (e?.status !== 404) throw e; })),
    names: () => asked((async () => {
      const out: string[] = [];
      for (let cursor: string | null = null; ;) {
        const page: { data?: { key?: unknown }[]; next_cursor?: string | null } = await api(vaultNamesRoute, { query: { limit: 1000, ...(cursor === null ? {} : { cursor }) }, ctx, timeoutMs: WAIT_MS });
        if (!Array.isArray(page?.data)) throw { kind: 'unavailable', status: 0, code: 'BAD_ANSWER' };
        for (const row of page.data) if (typeof row?.key === 'string') out.push(row.key);
        const next = typeof page.next_cursor === 'string' && page.next_cursor !== '' ? page.next_cursor : null;
        if (next === null || next === cursor) return out;
        cursor = next;
      }
    })()),
  };
}
/** One key, or null when it is not there. Asked with if_missing=empty: a stored key always has its timestamps, so a value
 *  that something else took away is never read as "no such key". The scrub copies the value out and wipes the answer's. */
export async function readVaultKey(ctx: Ctx, key: string): Promise<{ value: string; etag: string | null } | null> {
  let value: string | null = null;
  let none = false;
  let etag: string | null = null;
  const scrub = (r: unknown): void => {
    const d = (r as VaultKeyAnswer | null)?.data;
    if (!d || typeof d !== 'object') return;
    value = typeof d.value === 'string' ? d.value : null;
    none = d.value === null && d.created_at === null && d.updated_at === null;
    if ('value' in d) d.value = null;
  };
  try {
    await api(vaultKeyRoute, { params: { key }, query: { if_missing: 'empty' }, ctx, scrub, timeoutMs: WAIT_MS, onEtag: (t) => { etag = t; } });
  } catch (e) {
    if ((e as HubError)?.status === 404) return null;
    throw e;
  }
  if (none) return null;
  if (value === null) throw { kind: 'unavailable', status: 0, code: 'BAD_ANSWER' };
  return { value, etag };
}

// ---------------------------------------------------------------- reading the list

/** The rules' code: loaded only once there is something to read or to keep. */
const keeperCode = () => import('../kit/theme/v3/keeper');
const keptCode = () => import('../kit/theme/v3/kept');
function myCtx(): Ctx {
  const ctx = capture(null);
  ctx.pendingShown = true;
  return ctx;
}

let account: string | null = null;
let reading: Promise<void> | null = null;
let readAt = Number.NEGATIVE_INFINITY;
/** Counts what makes a read out of date: another account, and a change whose answer brought a newer list. */
let turn = 0;

/** Reads the list of the account shown now. One read at a time. */
export function refreshHubThemes(): Promise<void> {
  if (reading) return reading;
  const n = turn;
  const mine = readShown(n).finally(() => { if (reading === mine) reading = null; });
  return (reading = mine);
}
async function readShown(n: number): Promise<void> {
  if (account === null || loggingOut()) return;
  if (!can('vault')) return set({ s: 'right', list: null });
  readAt = Date.now();
  try {
    const stored = await readVaultKey(myCtx(), LIST_KEY);
    if (n !== turn) return;
    if (stored === null) return set({ s: 'none', list: null });
    const { readList } = await keptCode();
    if (n !== turn) return;
    const r = readList(stored.value);
    if (r.k === 'broken') set({ s: 'broken', list: null });
    else if (r.k !== 'none') set({ s: r.k === 'newer' ? 'newer' : 'ready', list: r.list });
  } catch (e) {
    if (n === turn) set(vaultWhy(e) === 'right' ? { s: 'right', list: null, error: e } : { s: 'failed', error: e });
  }
}

// ---------------------------------------------------------------- changes

let queue: Promise<unknown> = Promise.resolve();
let waiting = 0;
type Answer = Kept | Listed;
export type { Kept as KeptAnswer, KeepWhy, Listed as ListedAnswer } from '../kit/theme/v3/keeper';

/** Runs one change after those before it, for the account shown when it was asked for. */
function run<T extends Answer>(what: (k: Keeper) => Promise<T>): Promise<T> {
  const ctx = myCtx();
  const job = async (): Promise<T> => {
    if (!alive(ctx) || ctx.account === null) return { ok: false, why: 'failed' } as T;
    const code = await keeperCode();
    return take(ctx, await what(code.createKeeper({ vault: portOf(ctx, code) })));
  };
  waiting++;
  set({ busy: true });
  const out = queue.then(job).catch((e: unknown): T => ({ ok: false, why: 'failed', error: e }) as T).finally(() => {
    waiting--;
    set({ busy: waiting > 0 });
  });
  queue = out;
  return out;
}
/** Shows an answer's list, and keeps `again` in this module's hands, so its answer is shown too. */
function take<T extends Answer>(ctx: Ctx, r: T): T {
  if (r.ok) {
    if (r.list && account !== null && account === ctx.account) {
      turn++;
      reading = null;
      set({ s: 'ready', list: r.list });
    }
    return r;
  }
  const again = r.again as (() => Promise<T>) | undefined;
  return again ? { ...r, again: async () => take(ctx, await again()) } : r;
}

export const keepTheme = (t: NewTheme): Promise<Kept> => run((k) => k.create(t));
export const changeTheme = (on: Extract<Opened, { ok: true }>, to: Parameters<Keeper['change']>[1]): Promise<Kept> => run((k) => k.change(on, to));
export const undoTheme = (id: string): Promise<Kept> => run((k) => k.undo(id));
export const connectTheme = (id: string, own: string, to: OwnConnection | null): Promise<Kept> => run((k) => k.connect(id, own, to));
export const renameTheme = (id: string, name: string): Promise<Listed> => run((k) => k.rename(id, name));
export const startUsingTheme = (id: string): Promise<Listed> => run((k) => k.use(id));
export const switchKeptTheme = (to: 'full' | 'simple'): Promise<Listed> => run((k) => k.switchTo(to));
export const deleteTheme = (id: string): Promise<Listed> => run((k) => k.remove(id));
export const bringThemeBack = (id: string): Promise<Listed> => run((k) => k.bringBack(id));
export const deleteThemeForGood = (id: string, o?: { missing?: boolean }): Promise<Listed> => run((k) => k.removeForGood(id, o));
export const repairThemes = (): Promise<Listed> => run((k) => k.repair());
/** One theme, read now. Not a change: it waits for none. */
export async function openTheme(id: string): Promise<Opened> {
  const ctx = myCtx();
  if (ctx.account === null) return { ok: false, why: 'failed' };
  try {
    const code = await keeperCode();
    return await code.createKeeper({ vault: portOf(ctx, code) }).open(id);
  } catch (e) {
    return { ok: false, why: 'failed', error: e };
  }
}

// ---------------------------------------------------------------- files

/** One theme as a file for the person's own disk: its look and layout, never what stands behind its data. */
export async function themeToFile(e: { id: string; name: string; place: NewTheme['place'] }): Promise<{ ok: true; name: string; text: string } | Extract<Opened, { ok: false }>> {
  const o = await openTheme(e.id);
  if (!o.ok) return o;
  const { fileNameOf, themeFile } = await keptCode();
  return { ok: true, name: fileNameOf(e.name), text: themeFile(e.name, e.place, o.theme.document) };
}
export type FileWhy = 'size' | 'kind' | 'newer' | 'refused';
/** Adds a theme from a file, as a draft. `file`: why the file itself was not taken. */
export async function themeFromFile(file: Blob): Promise<Kept | { ok: false; file: FileWhy }> {
  const { FILE_MAX, readThemeFile } = await keptCode();
  if (file.size > FILE_MAX) return { ok: false, file: 'size' };
  const f = readThemeFile(await file.text());
  return f.ok ? keepTheme({ name: f.name, place: f.place, draft: true, document: f.read.canonical, connections: {} }) : { ok: false, file: f.why };
}

// ---------------------------------------------------------------- the wiring

function shown(): void {
  const now = loggingOut() ? null : shownId();
  if (now === account) return;
  account = now;
  forget();
  if (now !== null) void refreshHubThemes();
}
function forget(): void {
  turn++;
  reading = null;
  readAt = Number.NEGATIVE_INFINITY;
  set({ s: 'idle', list: null, busy: waiting > 0 });
}
function again(): void {
  if (account !== null && !state.busy && Date.now() - readAt >= READ_GAP_MS) void refreshHubThemes();
}

let stop: (() => void) | null = null;
/** Starts following the account's own themes. Once; returns the stop. */
export function startHubThemes(): () => void {
  if (!stop) {
    const offs = [
      subscribe(shown),
      hostEnv().onLifecycle('focus', again),
      hostEnv().onLifecycle('online', again),
      // A realm switch changes nothing here: the keys are the account's.
      onTeardown((reason) => { if (reason !== 'switch') { account = null; forget(); } }),
    ];
    stop = () => { for (const off of offs) off(); };
    shown();
  }
  return () => {
    stop?.();
    stop = null;
    account = null;
    forget();
  };
}
