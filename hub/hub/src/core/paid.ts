// What went through, until it shows: a plan that was paid or upgraded has a note from the server's "accepted" on. A read of
// the plans older than the note counts that plan as paid, so no page offers the same payment once more, whether the next
// read is slow, fails, or the page is loaded anew. An answer read after the payment always stands as it is.
//
// - Billing and Computers read the plans on their own; both pass their rows through withPaid(), each with its own time.
// - A note is finished (finishPaid) once the plans and the wallet were both read after it. A finished note is no longer
//   said or stored; this tab keeps its time, for a page that still holds an older read.
// - Stored for the account (registry.ts hub_paid_v1, gone at sign-out): the subscription's id, what was done and when. No
//   amount, no name. After a day it says nothing any more.
import { useSyncExternalStore } from 'react';
import { capture } from './ctx';
import { partitioned } from './kit-io';

export interface PaidNote { kind: 'pay' | 'upgrade'; at: number; done?: true }
export type PaidNotes = Readonly<Record<string, PaidNote>>;

/** Stands as the running operation of a plan whose payment is known before the server's answer names one. */
const PAID_OP = 'hub:paid';
const DAY = 86_400_000;
const NONE: PaidNotes = Object.freeze({});

let acct: string | null = null;
let notes: PaidNotes = NONE;
const seen = new Set<() => void>();
const subscribe = (fn: () => void) => { seen.add(fn); return () => void seen.delete(fn); };

const account = (): string => { try { return String(capture().account ?? ''); } catch { return ''; } };
const box = () => { try { return partitioned('hub_paid_v1', { scope: 'account', area: 'local', purge: true }); } catch { return null; } };
const isNote = (x: unknown): x is PaidNote => {
  const n = x as Partial<PaidNote> | null;
  return !!n && typeof n === 'object' && (n.kind === 'pay' || n.kind === 'upgrade') && typeof n.at === 'number' && n.at <= Date.now() && Date.now() - n.at < DAY;
};

/** This account's notes; storage is read once per account and page load. */
export function paidNotes(): PaidNotes {
  const now = account();
  if (now !== acct) {
    acct = now;
    let kept: unknown = null;
    try { kept = now ? box()?.get() : null; } catch { /* unreadable: nothing is known */ }
    const own = kept && typeof kept === 'object' && !Array.isArray(kept) ? Object.entries(kept).filter(([, n]) => isNote(n)) : [];
    notes = own.length ? (Object.fromEntries(own) as PaidNotes) : NONE;
  }
  return notes;
}
function put(next: PaidNotes): void {
  notes = next;
  const open = Object.fromEntries(Object.entries(next).filter(([, n]) => !n.done && isNote(n)));
  try { if (Object.keys(open).length) box()?.set(open); else box()?.remove(); } catch { /* it still holds in this tab */ }
  for (const fn of [...seen]) fn();
}

/** Tests: this page is loaded anew (storage stays). */
export function reloadPaid(): void { acct = null; notes = NONE; }

/** The server accepted this plan's payment or upgrade. */
export function notePaid(sub: string, kind: PaidNote['kind']): void {
  put({ ...paidNotes(), [sub]: { kind, at: Date.now() } });
}
/** The plans and the wallet were both read after every note up to `readAt`. */
export function finishPaid(readAt: number): void {
  const all = Object.entries(paidNotes());
  if (all.some(([, n]) => !n.done && n.at <= readAt)) put(Object.fromEntries(all.map(([id, n]) => [id, n.at <= readAt ? { ...n, done: true as const } : n])));
}
export const usePaidNotes = (): PaidNotes => useSyncExternalStore(subscribe, paidNotes, paidNotes);

/** The plans as read at `readAt`, with what went through after that read: a plan paid since is starting again (held, no
 *  deletion, a change running), one upgraded since has its change running. The same list when nothing did. */
export function withPaid<T extends { id: string; active_operation_id?: string | null }>(rows: readonly T[], readAt: number, now: PaidNotes): readonly T[] {
  // A row that is not an object is one the read did not deliver; it passes as it is.
  const since = (x: T | null): PaidNote | null => { const n = x && Object.hasOwn(now, x.id) ? now[x.id] : undefined; return n && readAt < n.at ? n : null; };
  if (!rows.some(since)) return rows;
  return rows.map((x) => {
    const n = since(x);
    if (!n) return x;
    const busy = { ...x, active_operation_id: x.active_operation_id || PAID_OP };
    return n.kind === 'pay' ? { ...busy, state: 'held', delete_at: null, hold_stop_at: null } : busy;
  });
}
