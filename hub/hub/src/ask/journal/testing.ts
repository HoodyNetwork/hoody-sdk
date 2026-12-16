// testing.ts: what tests (and accept/seam.ts) need of the journal's internals. Imported only by test files and by
// pages/apps/github/testing.ts (journal.conformance.test.ts checks it). Nothing here is reachable from production code.
import { withDest, type Dest } from '../data';
import { type Journal, internalsOf } from './index';
import { dismissal, type Dismissal } from './proof';
import { resetDoorForTests } from './door';
import { resetHeldForTests } from './held';
import { validEntry } from './entries';
import { LEASE_KEY, currentAccount, readStore, resetStoresForTests, updateStore } from './storage';
import { isRec, okHandle, seg } from './shape';
import type { Entry } from './types';

export { resetDoorForTests, resetHeldForTests, resetStoresForTests };
export { evidenceOf } from './evidence';
/** Exposes the journal record store to isolated tests. */
export const recordsForTests = (j: Journal) => internalsOf(j).records;
/** Issues dismissal evidence for a journal test. */
export const dismissalForTests = (): Dismissal => dismissal();
/** Marks `key` as minted by `j`, as if mint() had returned it. */
export function mintForTests(j: Journal, key: string): void { internalsOf(j).door.mintForTests(key); }
/** Plants a stored request entry (a request another tab or an earlier page life wrote), without the door. */
export function seedEntryForTests(j: Journal, e: Entry): 'ok' | 'account' | 'exists' | 'full' | 'unreadable' | 'failed' {
  const v = validEntry(e);
  const { entries } = internalsOf(j);
  return v ? entries.put(v, currentAccount()) : 'failed';
}
export { bindDestForTests, resetPageForTests } from './pageReset';
export { withDest, type Dest };

// ---- the session lease id store (hub_ai_lease_v1, {"<h>:<sid>": id}) ----
// No production code reads or writes it any more: the approver lease lives in memory (kit/agent/approver*). The key
// stays registered (core/registry.ts, term/env/persist.ts) so a value stored under it is still cleared with the
// account's other AI values; this adapter lets the storage tests prove that store's account partition and its
// keep-the-others writes.
//   set -> stored for this account only. drop -> true only if written, or if the key was absent on an ok read.
//   An unreadable read -> no conclusion (get null), no write.
const nameOf = (h: string, sid: string): string => `${h}:${sid}`;
const okId = (v: unknown): v is string => typeof v === 'string' && /^[\x21-\x7e]{1,128}$/.test(v);

export class Leases {
  /** The stored id, or null (absent, or unreadable: the caller concludes nothing from null). */
  get(h: string, sid: string): string | null {
    if (!okHandle(h) || !seg(sid)) return null;
    const r = readStore(LEASE_KEY);
    if (r.s !== 'ok' || !isRec(r.v)) return null;
    const v = r.v[nameOf(h, sid)];
    return okId(v) ? v : null;
  }
  set(h: string, sid: string, id: string): boolean {
    if (!okHandle(h) || !seg(sid) || !okId(id)) return false;
    const acct = currentAccount();
    const r = updateStore(LEASE_KEY, (cur) => {
      if (currentAccount() !== acct) return null;
      const map = cur.s === 'missing' ? {} : isRec(cur.v) ? { ...cur.v } : null;
      if (map === null) return null;
      map[nameOf(h, sid)] = id;
      return { set: map };
    }, { keepOthers: true });
    return r === 'ok' || r === 'same';
  }
  drop(h: string, sid: string): boolean {
    if (!okHandle(h) || !seg(sid)) return false;
    const acct = currentAccount();
    let blocked = false;
    const r = updateStore(LEASE_KEY, (cur) => {
      if (currentAccount() !== acct) { blocked = true; return null; }
      if (cur.s === 'missing') return null;
      if (!isRec(cur.v)) { blocked = true; return null; }
      const name = nameOf(h, sid);
      if (!Object.prototype.hasOwnProperty.call(cur.v, name)) return null;
      const map = { ...cur.v };
      delete map[name];
      return Object.keys(map).length ? { set: map } : { remove: true };
    }, { keepOthers: true });
    return !blocked && (r === 'ok' || r === 'same');
  }
}
