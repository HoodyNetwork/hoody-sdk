// A locked change whose hold ends only by a Check again (or Stop tracking): one implementation for Knowledge → Memory's admin
// changes (knowledge/memory/admin.ts), Connections → MCP servers (settings/connections/mcp.data.ts) and Rules & safety's
// rules save (settings/rules/data.ts).
//
// Nothing infers that a change went through. A hold ends only by a Check again: ONE new read started after that press, for
// the hold held at that moment, judged by the caller's `proves` on what that read fetched, and freed by core against the hold
// it captured when the read began. Any other read (core's own, a background refresh, another tab's) frees nothing: `proves`
// answers nothing unless a press of Check again is in flight for this very hold (the probe). A new press or Stop tracking
// moves the epoch, so a check that was out when either happened says it ended nothing. A hold that goes, however it went,
// makes the place's reads stale: they are read again (reads only; nothing is claimed).
// The caller keeps what is its own: Memory's notice names, MCP's holds of the other folders.
import { heldChanges, refreshFresh, useLockedChange, type Ctx, type HeldChange, type LockedResult, type Route } from '@core';
import { useCallback, useEffect, useRef } from 'react';
import { useHeldIn } from '../heldIn';

export type ReadKey = (k: readonly unknown[]) => boolean;
export const keyOfIdentity = (identity: unknown): string => JSON.stringify(identity ?? null);

export interface ProbedChange<V, D> {
  run: (v: V) => Promise<LockedResult<D>>;
  state: 'free' | 'running' | 'pending';
  held: HeldChange | null;
  /** One new read for the hold held now; true when that check ended the hold. It says nothing about whether the change went through. */
  check: () => Promise<boolean>;
  /** Stop tracking the hold the warning showed (captured when it opened): frees that one send only, never one that came after. */
  stopWaiting: (shown: HeldChange) => Promise<boolean>;
}

export interface ProbedOptions<V, D> {
  /** The change's id (useLockedChange's). */
  id: string;
  send: (v: V, ctx: Ctx) => Promise<D>;
  lock: string;
  route: Route;
  lockKey: (v: V) => unknown;
  identity: (v: V) => unknown;
  page: string;
  /** The place's realm, where its changes are filed (sentIn) and their holds looked up, never the top bar's; undefined: no
   *  place (nothing is held, nothing is read). */
  realm: string | undefined;
  /** Whether a held change's identity is this place's. */
  pick: (identity: Record<string, unknown>) => boolean;
  /** The place's reads now (stable; reads refs when the place moves). */
  reads: () => readonly ReadKey[];
  /** What the press's own read proves about the held change. */
  proves: (identity: unknown, answers: readonly (readonly unknown[])[]) => 'applied' | 'not_applied' | undefined;
  /** A hold went (however): default reads the place again. */
  onHeldGone?: () => void;
}

export function useProbedChange<V, D>(o: ProbedOptions<V, D>): ProbedChange<V, D> {
  const probe = useRef<{ hold: string; key: string } | null>(null);
  const realmRef = useRef(o.realm);
  realmRef.current = o.realm;
  const { pick, reads, lock } = o;
  const heldNow = useCallback((): HeldChange | null => {
    const realm = realmRef.current;
    if (realm === undefined) return null;
    return heldChanges(lock, { realm }).find((x) => pick((x.identity ?? {}) as Record<string, unknown>)) ?? null;
  }, [lock, pick]);
  const proves = useRef(o.proves);
  proves.current = o.proves;
  const locked = useLockedChange<V, D>(
    (v, _idem, ctx) => o.send(v, ctx),
    reads(),
    o.id,
    {
      lock, route: o.route, sentIn: o.realm, lockKey: o.lockKey, identity: o.identity, page: o.page,
      proves: (identity, answers) => {
        const pr = probe.current;
        if (!pr || pr.key !== keyOfIdentity(identity)) return undefined;
        const now = heldNow();
        if (!now || now.hold !== pr.hold || keyOfIdentity(now.identity) !== pr.key) return undefined;
        return proves.current(identity, answers);
      },
    },
  );
  const held = useHeldIn(lock, pick, o.realm ?? null);
  // Counts what ends a hold's story (a new press, a Stop tracking).
  const epoch = useRef(0);
  const gone = useRef(o.onHeldGone);
  gone.current = o.onHeldGone;
  const prevHeld = useRef<HeldChange | null>(held);
  useEffect(() => {
    const prev = prevHeld.current;
    prevHeld.current = held;
    if (!prev || (held && held.hold === prev.hold)) return;
    if (gone.current) { gone.current(); return; }
    for (const r of reads()) { try { void refreshFresh(r).catch(() => undefined); } catch { /* a read that cannot start changes nothing */ } }
  }, [held, reads]);
  const run = useCallback((v: V): Promise<LockedResult<D>> => {
    epoch.current += 1;
    probe.current = null;
    return locked.run(v);
  }, [locked]);
  const check = useCallback(async (): Promise<boolean> => {
    const h = heldNow();
    if (!h || typeof h.hold !== 'string' || h.hold === '') return false;
    const mine = epoch.current;
    const pr = { hold: h.hold, key: keyOfIdentity(h.identity) };
    probe.current = pr;
    // The read this check judges is one this press sends: any read already out (core's automatic read-back, a refresh) is
    // cancelled and answers nobody, and the read-back below joins the one sent here, never an older one.
    for (const r of reads()) { try { void refreshFresh(r, { own: true }).catch(() => undefined); } catch { /* a read that cannot start proves nothing */ } }
    try { await locked.readBack(); } finally { if (probe.current === pr) probe.current = null; }
    return epoch.current === mine && heldNow() === null;
  }, [locked, heldNow, reads]);
  const stopWaiting = useCallback(async (shown: HeldChange): Promise<boolean> => {
    epoch.current += 1;
    probe.current = null;
    // Core frees the hold only while it is still this send (identity and hold token): a replacement that came after the
    // warning opened stays held.
    return typeof shown.hold === 'string' && shown.hold !== '' ? locked.dismissOne(shown.identity, { hold: shown.hold }) : false;
  }, [locked]);
  return { run, state: locked.state, held, check, stopWaiting };
}
