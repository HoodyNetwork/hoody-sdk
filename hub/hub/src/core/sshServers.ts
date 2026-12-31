// sshServers.ts: the servers over SSH a person keeps, that are no Hoody computers: a name, the address, the user, the port and the
// computer the connection goes through. Never a password and never a key.
//
// - One key of the account's vault, always the Global part, so every device that is signed in to the account shows the same list.
//   It is read when something first shows the list, when another account is shown, and again on focus and online, at least
//   READ_GAP_MS apart. A session without the vault's right asks nothing (`right`), nor does one from somebody's access key: the
//   vault is the account's own.
// - Once followed, another account and a sign-out are heard also while nothing shows the list: no list outlives its account.
// - A change reads the list, changes it and writes it back only if nobody changed it in between (If-Match); if somebody did, it
//   begins again. An answer that was lost is read back. Changes run one after the other.
// - A list a newer Hoody wrote, or one that cannot be read, is never written over (`foreign`).
// - An answer belongs to the account it was asked for: when another is shown by then it is dropped.
import { useEffect, useSyncExternalStore } from 'react';
import { api } from './api';
import { alive, capture, loggingOut, shownId, subscribe, tokenSession, type Ctx } from './ctx';
import { hostEnv } from './host-env';
import { readVaultKey, vaultWhy } from './hubThemes';
import { onTeardown, vaultKeyPutRoute, type VaultKeyAnswer } from './realm';
import { can } from './token';

export const SSH_SERVERS_KEY = 'hoody.ssh-servers';
const READ_GAP_MS = 60_000;
const WAIT_MS = 15_000;
const TRIES = 4;

export interface KeptSsh {
  readonly id: string;
  readonly name: string;
  readonly host: string;
  readonly user: string;
  readonly port: number;
  /** The computer it goes through, by id. */
  readonly computer: string;
  /** What it asks for each time it opens; left out: a key that is on that computer. Only the word, never the password or the key. */
  readonly sign?: 'password' | 'key';
}
export const KEPT_MAX = 30;
export const KEPT_NAME_MAX = 40;

const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() !== '' && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v) ? v.trim() : null);

/** The rows of a stored list; one that is not whole is left out. */
export function parseKept(raw: unknown): readonly KeptSsh[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.flatMap((x): KeptSsh[] => {
    const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const [id, name, host, user, computer] = [text(r.id, 40), text(r.name, KEPT_NAME_MAX), text(r.host, 253), text(r.user, 64), text(r.computer, 64)];
    const port = r.port;
    if (!id || !name || !host || !user || !computer || typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535 || seen.has(id)) return [];
    seen.add(id);
    return [{ id, name, host, user, port, computer, ...(r.sign === 'password' || r.sign === 'key' ? { sign: r.sign } : {}) }];
  }).slice(0, KEPT_MAX);
}
/** The stored text as a list; null: not ours to write over (a newer version, or no list at all). */
export function readStored(value: string | null): readonly KeptSsh[] | null {
  if (value === null) return [];
  try {
    const v = JSON.parse(value) as { v?: unknown; servers?: unknown } | null;
    return v && typeof v === 'object' && v.v === 1 && Array.isArray(v.servers) ? parseKept(v.servers) : null;
  } catch { return null; }
}

/** Puts one in: in its place when it is there already, else last. A full list stays as it is. */
export const withKept = (list: readonly KeptSsh[], one: KeptSsh): readonly KeptSsh[] =>
  list.some((x) => x.id === one.id) ? list.map((x) => (x.id === one.id ? one : x)) : list.length >= KEPT_MAX ? list : [...list, one];
const without = (list: readonly KeptSsh[], id: string): readonly KeptSsh[] => (list.some((x) => x.id === id) ? list.filter((x) => x.id !== id) : list);

/** `idle`: not read yet. `ready`: `list` is what the account holds. `right`: this session may not read the vault. `foreign`: the list is
 *  not written over. `failed`: not reached; `list` is then the last one known. */
export interface SshServersState { readonly s: 'idle' | 'ready' | 'right' | 'foreign' | 'failed'; readonly list: readonly KeptSsh[] }
/** Why a change was not kept. `gone`: the account or realm it was asked in is no longer shown, so nobody is told. */
export type SshKeptWhy = 'right' | 'foreign' | 'full' | 'failed' | 'gone';

const IDLE: SshServersState = Object.freeze({ s: 'idle', list: [] });
let state = IDLE;
let account: string | null = null;
let readAt = Number.NEGATIVE_INFINITY;
let reading: Promise<void> | null = null;
/** Counts what makes a read out of date: another account, or a change. */
let turn = 0;
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();
function set(next: SshServersState): void {
  state = Object.freeze(next);
  for (const l of [...listeners]) l();
}
const mayRead = (): boolean => can('vault') && !tokenSession();
function ctxNow(): Ctx {
  const ctx = capture(null);
  ctx.pendingShown = true;
  return ctx;
}

/** Reads the list of the account shown now. One read at a time. */
export function refreshSshServers(): Promise<void> {
  if (reading) return reading;
  const n = turn;
  const mine = read(n).finally(() => { if (reading === mine) reading = null; });
  return (reading = mine);
}
async function read(n: number): Promise<void> {
  if (account === null || loggingOut()) return;
  if (!mayRead()) return set({ s: 'right', list: [] });
  const ctx = ctxNow();
  // Signed out or changed in another tab, and not told here yet: nobody to ask for. Being told empties the list.
  if (!alive(ctx)) return;
  readAt = Date.now();
  try {
    const stored = await readVaultKey(ctx, SSH_SERVERS_KEY);
    if (n !== turn) return;
    const list = readStored(stored?.value ?? null);
    set(list === null ? { s: 'foreign', list: [] } : { s: 'ready', list });
  } catch (e) {
    if (n !== turn) return;
    // Another realm was chosen meanwhile: nothing failed, the same account is asked again.
    if (!alive(ctx)) return read(n);
    set(vaultWhy(e) === 'right' ? { s: 'right', list: [] } : { s: 'failed', list: state.list });
  }
}

const dropValue = (r: unknown): void => { const d = (r as VaultKeyAnswer | null)?.data; if (d && typeof d === 'object' && 'value' in d) d.value = null; };
async function apply(ctx: Ctx, to: (l: readonly KeptSsh[]) => readonly KeptSsh[] | 'full'): Promise<SshKeptWhy | null> {
  if (!alive(ctx) || ctx.account === null) return 'gone';
  if (!mayRead()) return 'right';
  for (let i = 0; i < TRIES; i++) {
    try {
      const stored = await readVaultKey(ctx, SSH_SERVERS_KEY);
      const had = readStored(stored?.value ?? null);
      if (had === null) return 'foreign';
      const next = to(had);
      if (next === 'full') return 'full';
      if (next !== had) {
        const on = stored === null ? { ifNoneMatch: '*' as const } : stored.etag === null ? null : { ifMatch: stored.etag };
        // Without a version nothing can be written safely.
        if (on === null) return 'failed';
        await api(vaultKeyPutRoute, { params: { key: SSH_SERVERS_KEY }, body: { value: JSON.stringify({ v: 1, servers: next }) }, ctx, scrub: dropValue, timeoutMs: WAIT_MS, recovers: true, ...on });
      }
      if (alive(ctx) && account === ctx.account) {
        turn++;
        reading = null;
        readAt = Date.now();
        set({ s: 'ready', list: next });
      }
      return null;
    } catch (e) {
      const why = vaultWhy(e);
      // Changed in between, or its answer was lost: read again, and write only what is not there yet.
      if (!alive(ctx)) {
        // Another realm of the same account: what it came to stands in the vault.
        if (account !== null && account === ctx.account) { turn++; reading = null; void refreshSshServers(); }
        return 'gone';
      }
      if (why === 'changed' || why === 'unknown') continue;
      return why === 'right' ? 'right' : 'failed';
    }
  }
  return 'failed';
}
function change(to: (l: readonly KeptSsh[]) => readonly KeptSsh[] | 'full'): Promise<SshKeptWhy | null> {
  const ctx = ctxNow();
  const out = queue.then(() => apply(ctx, to));
  queue = out.catch(() => undefined);
  return out;
}
const same = (a: KeptSsh, b: KeptSsh): boolean => a.name === b.name && a.host === b.host && a.user === b.user && a.port === b.port && a.computer === b.computer && a.sign === b.sign;
/** Keeps one, or its change. null: kept; else why not. */
export const keepSshServer = (one: KeptSsh): Promise<SshKeptWhy | null> => change((l) => {
  const had = l.find((x) => x.id === one.id);
  return had ? (same(had, one) ? l : withKept(l, one)) : l.length >= KEPT_MAX ? 'full' : withKept(l, one);
});
export const forgetSshServer = (id: string): Promise<SshKeptWhy | null> => change((l) => without(l, id));

function shown(): void {
  const now = loggingOut() ? null : shownId();
  if (now === account) return;
  account = now;
  forgetAll();
  if (now !== null && users > 0) void refreshSshServers();
}
function forgetAll(): void {
  turn++;
  reading = null;
  readAt = Number.NEGATIVE_INFINITY;
  set(IDLE);
}
const again = (): void => { if (account !== null && Date.now() - readAt >= READ_GAP_MS) void refreshSshServers(); };

let users = 0;
let stop: (() => void) | null = null;
let unhear: (() => void) | null = null;
/** From the first follower on, for good. */
function hear(): void {
  if (unhear) return;
  // A realm switch changes nothing here: the key is the account's.
  const offs = [subscribe(shown), onTeardown((reason) => { if (reason !== 'switch') { account = null; forgetAll(); } })];
  unhear = () => { for (const off of offs) off(); };
}
function follow(): () => void {
  users++;
  if (!stop) {
    hear();
    const offs = [hostEnv().onLifecycle('focus', again), hostEnv().onLifecycle('online', again)];
    stop = () => { for (const off of offs) off(); };
    shown();
    again();
  }
  return () => {
    if (--users > 0) return;
    stop?.();
    stop = null;
  };
}
function listen(l: () => void): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}
/** The kept servers of the account shown. */
export function useSshServers(): SshServersState {
  useEffect(follow, []);
  return useSyncExternalStore(listen, () => state, () => IDLE);
}
/** The session is over (dispose.ts), after its account: the list, and a read or a change still under way, go with it. Something that
 *  still shows the list had it read once more between the teardown and this. Who follows it stays. */
export function resetSshServers(): void {
  account = null;
  queue = Promise.resolve();
  forgetAll();
}
/** Tests: as if nothing had been read, and nobody followed. */
export function resetSshServersForTests(): void {
  stop?.();
  stop = null;
  unhear?.();
  unhear = null;
  users = 0;
  resetSshServers();
}
