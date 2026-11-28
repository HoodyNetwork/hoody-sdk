// admit.ts: the last launch places, shared by every tab of the account. A launch not settled keeps its stored row
// (recent.ts, at most LIMITS.open of them), but an Open whose progress has not stored a row yet is known only to the
// tab that sent it. So each admitted Open also writes a reservation here, and the check and the write run under one
// cross-tab lock (the host's lock manager, as core's change store uses): two tabs at the last place never both send.
//
// - A reservation is the Open's id (its tab and its row key) and an expiry. The sending tab renews it while the Open
//   is out and removes it once a row stores the launch (the row counts from then) or the Open ends; a reservation of
//   a tab that went away expires (RESERVE_TTL_MS) and frees its place.
// - Removal and renewal are read-modify-write too, so they run under the same lock: an unlocked removal could drop
//   another tab's newer reservation and let a second Open in.
// - Without a lock manager (or when its request fails) the check still runs on this tab's own view: nothing is
//   coordinated, as before tabs could share one.
// - Kept in the shell's account-partitioned storage (registered in core/registry.ts and shared.js, purged with the
//   account); without the shell's helper, in memory.
import { hostEnv, partitioned } from '@core';

const LOCK = 'hub-apps-launch-admit';
/** A reservation lives this long past its last renewal: well over a hidden tab's throttled timers (about one a minute),
 *  which renew it late, never too late; keepLaunch also renews it whenever the tab is hidden or shown again. */
export const RESERVE_TTL_MS = 180_000;
/** The sending tab renews its reservations this often while their Opens are out. */
export const RESERVE_BEAT_MS = 20_000;
const MAX = 128;

export interface Reservation { id: string; exp: number }
let mem: Reservation[] = [];

/** The shared reservation list. Only a missing shell helper falls back to this tab's memory; a key the registry does
 *  not hold (core/registry.ts and shared.js) throws: a silent fallback would leave every tab with its own list and
 *  the places uncoordinated. */
function box() {
  try {
    return partitioned('hub_apps_opening_v1', { scope: 'account', area: 'local', purge: true });
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code === 'STORE_UNREGISTERED') throw e;
    return null;
  }
}
const valid = (r: unknown): r is Reservation =>
  !!r && typeof r === 'object' && typeof (r as Reservation).id === 'string' && (r as Reservation).id !== '' && typeof (r as Reservation).exp === 'number' && Number.isFinite((r as Reservation).exp);
/** The live reservations (expired ones left out). Unreadable storage reads as none: the stored rows still bound it. */
function read(now: number): Reservation[] {
  const b = box();
  let v: unknown = mem;
  if (b) {
    try {
      v = b.get();
    } catch {
      v = null;
    }
  }
  return (Array.isArray(v) ? v : []).filter(valid).filter((r) => r.exp > now).slice(0, MAX);
}
function write(rs: Reservation[]): void {
  mem = rs;
  const b = box();
  if (!b) return;
  try {
    b.set(rs);
  } catch {
    /* kept in memory for this tab */
  }
}
async function locked<T>(fn: () => T): Promise<T> {
  const locks = hostEnv().locks;
  if (!locks || typeof locks.request !== 'function') return fn();
  try {
    return await locks.request(LOCK, { mode: 'exclusive' }, () => fn());
  } catch {
    return fn();
  }
}

/** This tab's id: part of every reservation it writes, so two tabs opening the same row key stay two. */
export const TAB = `t${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;

/**
 * Admits Open `id` when `room(others)` (the places left, given every other live reservation's id) is above 0, and
 * reserves its place in the same locked step. 'full' writes nothing.
 */
export function admitLaunch(id: string, room: (others: readonly string[]) => number): Promise<'admitted' | 'full'> {
  return locked(() => {
    const now = Date.now();
    const others = read(now).filter((r) => r.id !== id);
    if (room(others.map((r) => r.id)) <= 0) return 'full' as const;
    write([...others, { id, exp: now + RESERVE_TTL_MS }]);
    return 'admitted' as const;
  });
}
/** This tab's Opens still out whose place keepLaunch keeps: from keepLaunch until its stop or releaseLaunch. */
const kept = new Set<string>();
/** Moves the expiry of Open `id` on while keepLaunch keeps it. A reservation that lapsed while the Open was still out
 *  (no script of the tab ran for longer than RESERVE_TTL_MS: a frozen or suspended tab, a device asleep) is written
 *  again: the Open is still out and takes its place from now on. Once released (its row is stored, or it ended)
 *  nothing is written. */
export function renewLaunch(id: string): Promise<void> {
  return locked(() => {
    if (!kept.has(id)) return;
    const now = Date.now();
    write([...read(now).filter((r) => r.id !== id), { id, exp: now + RESERVE_TTL_MS }]);
  });
}
/** Keeps Open `id`'s reservation while it is out: renewed every RESERVE_BEAT_MS and on every visibility change (a tab
 *  going hidden renews before its timers slow down; one shown again renews at once). Returns the stop. */
export function keepLaunch(id: string): () => void {
  kept.add(id);
  const renew = () => { void renewLaunch(id); };
  const beat = setInterval(renew, RESERVE_BEAT_MS);
  const offVisibility = hostEnv().onVisibilityChange(renew);
  return () => {
    kept.delete(id);
    clearInterval(beat);
    offVisibility();
  };
}
/** Drops the reservation of Open `id` (its row is stored, or it ended). */
export function releaseLaunch(id: string): Promise<void> {
  // At once, not under the lock: a renewal queued before this release never writes the place back.
  kept.delete(id);
  return locked(() => {
    const rs = read(Date.now());
    if (rs.some((r) => r.id === id)) write(rs.filter((r) => r.id !== id));
  });
}
/** Tests only: what a fresh tab of the account holds in memory (nothing); the shared storage is left as it is. */
export function forgetTabMemoryForTests(): void {
  mem = [];
}
/** Tests only. */
export function resetAdmitForTests(): void {
  mem = [];
  kept.clear();
  write([]);
}
