// One lifecycle press at a time per computer: a second press while the first is out sends
// nothing; an answer that may have gone through stays "pending" until the list is read again. The pending state
// is core's lock ('computer.lifecycle'), not this hook's state, so a remount, another page or a closed pane keeps it.
import { alive, forgetVersion, capture, computerLifecycle, heldChanges, LIFECYCLE, noteSending, restartLeave, routingNode, settledBy, settleLifecycle, settlingOf, useChangesVersion, useSettling, watchRestart, type HeldChange, type HeldFrom, type HubError, type RefusalFacts } from '@core';
import type { OutcomeKind } from '@kit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLifecycle } from '../data';
import { computerKey, forgetComputer } from './desktopSlots';
import { asUnknown, useShownRealm } from './runner';
import { withoutKit, type Op } from '../logic';
import type { Computer } from '../types';

export interface OpState {
  kind: 'busy' | OutcomeKind;
  op: Op;
  /** `busy` only: the API said done and the list still showed the old state at the time limit ("Still stopping", Check again). */
  late?: boolean;
  code?: string;
  /** A refusal's facts (status, retry wait, trace id, route) for the banner's Details, beside `code`. */
  facts?: RefusalFacts;
  /** A held change another page sent (Home, Board, Bots): read-only here, with a link to that page (Held). */
  elsewhere?: { from: HeldFrom | null };
  /** The held change shown (core's token for that one send): Dismiss frees this hold and no other. */
  hold?: string;
}

/** How one press ended. `none`: nothing was sent, another change of this computer is out or held. */
export interface PressEnd { outcome: OutcomeKind | 'none'; code?: string; facts?: RefusalFacts }

const NO_LISTS: readonly never[] = [];

/** For a Start outside this page (Home, Files): `waits` from the press until a list shows the computer running, so the button never
 *  comes back for a moment. `sending(op)` at the press; its answer takes whether the API confirmed it. */
export function useWaking(row: { readonly id: string; readonly status: string }) {
  useSettling();
  const s = settlingOf(row, LIFECYCLE);
  return {
    waits: s !== null && !s.late,
    sending: (op: Op) => {
      const answered = noteSending(row.id, LIFECYCLE, op);
      return (done: boolean) => { if (done) settleLifecycle(row, op); answered(); };
    },
  };
}

/** A change of this computer is out or held: nothing else is sent. One that is late takes a press again, or the person is stuck. */
export const isOut = (op: OpState | undefined): boolean => (op?.kind === 'busy' && !op.late) || op?.kind === 'pending';
/** The change a forced stop may follow: one of this page that failed, takes too long or was never answered. */
export const triedOp = (op: OpState | undefined): Op | undefined => (!op || op.elsewhere || (op.kind === 'busy' && !op.late) ? undefined : op.op);
/** The words' key of a change under way: "Stopping", and past the time limit "Still stopping". */
export const busyKey = (op: OpState) => (op.late ? `op.late.${op.op}` as const : `op.busy.${op.op}` as const);

/** The facts core kept from a refusal's answer (core's RefusalFacts), never its message. */
const refusalFacts = (e: HubError | undefined): RefusalFacts => ({
  ...(typeof e?.status === 'number' ? { status: e.status } : {}),
  ...(typeof e?.retryAfter === 'number' ? { retryAfter: e.retryAfter } : {}),
  ...(typeof e?.traceId === 'string' ? { traceId: e.traceId } : {}),
  ...(typeof e?.route === 'string' ? { route: e.route } : {}),
});

/** The pages that send a lifecycle change from this folder: the Computers page, and Home through its widget. */
export type LifecyclePage = 'computers' | 'home';
/** Another page's lifecycle change (core's heldBy for that page's sender): only the sender can dismiss it. */
export const lifecycleElsewhere = (h: HeldChange, page: LifecyclePage = 'computers'): { from: HeldFrom | null } | undefined =>
  computerLifecycle.forPage(page).heldBy(h) === 'other' ? { from: h.from } : undefined;

/** The lifecycle hold of `computer` a surface shows and acts on. Core keys the lock by the computer in every realm
 *  view, so there is at most one; the newest if ever more. Display, Check again and Dismiss all read this one. */
export function lifecycleHeldOf(computer: string, realm: string): HeldChange | null {
  const hs = heldChanges('computer.lifecycle', { realm }).filter((h) => (h.identity as { computer?: unknown } | null)?.computer === computer);
  return hs[hs.length - 1] ?? null;
}

/** The person's warned Dismiss of the hold a surface showed (`shown`, its token), sent as `page`. Read again at the
 *  press in the realm core reads now: nothing is freed unless that same hold is still there and is `page`'s own.
 *  Core then frees that one send by its token, so a hold that went pending after the press (another page's, or a
 *  later one of this page) stays held. True when the Dismiss was sent. */
export async function dismissShownLifecycle(computer: string, shown: string | undefined, page: LifecyclePage): Promise<boolean> {
  const now = lifecycleHeldOf(computer, capture().realm);
  if (!now || shown === undefined || now.hold !== shown || lifecycleElsewhere(now, page)) return false;
  const op = (now.identity as { op?: Op } | null)?.op;
  if (!op) return false;
  // Core frees the send only while `shown` still holds the lock; its answer is the outcome.
  return computerLifecycle.forPage(page).dismiss({ id: computer, op }, shown);
}

/** `lists`: the page's rows and when each list was read. A press the API confirmed stays busy until a row shows it (core/settling.ts). */
export function useLifecycleOps(reload: () => Promise<unknown>, lists: readonly { rows: readonly Computer[]; at: number }[] = NO_LISTS) {
  const settling = useSettling();
  useEffect(() => { for (const l of lists) settledBy(l.rows, l.at); }, [lists]);
  const [local, setOps] = useState<Readonly<Record<string, OpState>>>({});
  const lifecycle = useLifecycle();
  const version = useChangesVersion();
  const realm = useShownRealm();
  // Held under the shared lock: what may have gone through, whoever sent it (this hook, an earlier mount, another page).
  const ops = useMemo(() => {
    const out: Record<string, OpState> = {};
    for (const [id, o] of Object.entries(local)) if (o.kind !== 'pending') out[id] = o;
    const ids = new Set<string>();
    for (const h of heldChanges('computer.lifecycle', { realm })) {
      const id = (h.identity as { computer?: unknown } | null)?.computer;
      if (typeof id === 'string') ids.add(id);
    }
    for (const id of ids) {
      const h = lifecycleHeldOf(id, realm);
      if (!h || out[id]?.kind === 'busy') continue;
      const elsewhere = lifecycleElsewhere(h);
      out[id] = { kind: 'pending', op: (h.identity as { op?: Op } | null)?.op ?? local[id]?.op ?? 'start', ...(elsewhere ? { elsewhere } : {}), ...(h.hold !== undefined ? { hold: h.hold } : {}) };
    }
    for (const l of lists) for (const c of l.rows) {
      const s = settlingOf(c, LIFECYCLE, l.at);
      if (s && out[c.id]?.kind !== 'busy' && out[c.id]?.kind !== 'pending') out[c.id] = { kind: 'busy', op: s.value as Op, ...(s.late ? { late: true } : {}) };
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [local, version, realm, lists, settling]);
  const set = useCallback((id: string, next: OpState | undefined) => {
    setOps((prev) => {
      const out = { ...prev };
      if (next) out[id] = next;
      else delete out[id];
      return out;
    });
  }, []);

  // The computers with a press out, kept outside the render: two presses before React commits the first one's
  // 'busy' both see the old `ops`, and the second would be refused by core (BUSY) and replace the first one's
  // busy state while its request is still out.
  const inFlight = useRef(new Set<string>());
  // Closed: a restart that still waits for another tab must not go out later (core's restartLeave).
  const closed = useRef(new AbortController());
  useEffect(() => {
    if (closed.current.signal.aborted) closed.current = new AbortController();
    return () => closed.current.abort();
  }, []);
  const run = useCallback(
    /** `follow`: a restart pressed for this one computer is followed until its agent answers again, as one from the version line.
     *  Not for a selection: each one followed is asked every few seconds. The answer says how this one press ended. */
    async (c: Computer, op: Op, follow = false, freed = false): Promise<PressEnd> => {
      if (inFlight.current.has(c.id) || (!freed && isOut(ops[c.id]))) return { outcome: 'none' };
      const ctx = capture();
      inFlight.current.add(c.id);
      set(c.id, { kind: 'busy', op });
      const answered = noteSending(c.id, LIFECYCLE, op);
      const node = routingNode(c);
      const press = op === 'restart' ? restartLeave(closed.current.signal) : undefined;
      const followed = follow && op === 'restart' && node && c.project_id && !withoutKit(c)
        ? watchRestart({ project: { id: c.project_id }, container: { id: c.id, server_name: node } }, press?.leave) : undefined;
      const res = await lifecycle.run({ id: c.id, op }, press?.leave).catch(() => null).finally(() => { press?.end(); inFlight.current.delete(c.id); });
      const r = asUnknown({ outcome: (res ? res.outcome : 'pending') as OutcomeKind, code: res?.error?.code ?? undefined });
      followed?.(r.outcome === 'done');
      if (r.outcome === 'done') {
        // A restart can be over before the list ever shows it off: what was open on its desktops ends here too, and their last picture.
        if (alive(ctx) && (op === 'start' || op === 'restart')) { forgetVersion(c.id); forgetComputer(computerKey(c)); }
        // Busy until the list says the new state, however late that is (settlingOf above keeps it after this read).
        settleLifecycle(c, op);
        answered();
        await reload().catch(() => undefined);
        set(c.id, undefined);
        return { outcome: 'done' };
      }
      answered();
      if (r.outcome === 'stale') set(c.id, undefined);
      else if (r.outcome === 'pending') set(c.id, { kind: 'pending', op }); // held by core's lock; shown from there
      else set(c.id, { kind: r.outcome, op, ...(r.code ? { code: r.code } : {}), facts: refusalFacts(res?.error) });
      return { outcome: r.outcome, ...(r.code ? { code: r.code } : {}), facts: refusalFacts(res?.error) };
    },
    [ops, lifecycle, reload, set],
  );

  /** Read the list again (never resend); the press is settled when the row shows the asked-for state. */
  const check = useCallback(
    async (c: Computer) => {
      // Read back first (nothing is sent); the unknown state clears only after a fresh, successful read. Only the
      // hold this row shows (its token, taken before any await) is read and judged: another computer's held
      // change stays as it is. A row without a token is not judged at all: the list is read again for display and
      // every hold stays (a bare read-back would judge every pending send of the lifecycle, other rows' included).
      const ctx = capture();
      const hold = ops[c.id]?.hold;
      const ok = hold !== undefined && hold !== '' ? await lifecycle.readBack({ hold }).catch(() => false) : false;
      await reload();
      if (ok) {
        if (alive(ctx) && (ops[c.id]?.op === 'start' || ops[c.id]?.op === 'restart')) { forgetVersion(c.id); forgetComputer(computerKey(c)); }
        set(c.id, undefined);
      }
    },
    [reload, set, lifecycle, ops],
  );

  /** A held change (may have gone through) is released in core's lock only after the person's warned Dismiss, and
   *  only the one shown (its token): another page's, or one that went pending since, stays (dismissShownLifecycle). */
  const dismiss = useCallback(
    async (c: Computer): Promise<boolean> => {
      const freed = await dismissShownLifecycle(c.id, ops[c.id]?.hold, 'computers');
      // The band is drawn from core's holds; this page's own pending entry goes either way, so it cannot outlive them.
      set(c.id, undefined);
      return freed;
    },
    [set, ops],
  );
  /** A forced stop after a Stop or Restart nobody answered: that one's hold is freed first (its confirm says what happens), and
   *  only the hold shown. If it is gone by then the change went through, and nothing more is sent. */
  const force = useCallback(async (c: Computer): Promise<PressEnd> => {
    const held = ops[c.id]?.kind === 'pending';
    if (held && !(await dismiss(c))) return { outcome: 'none' };
    return run(c, 'force-stop', false, held);
  }, [ops, dismiss, run]);
  /** A definite refusal (failed, not sent) only leaves this page's banner: nothing is held, so nothing in core is freed. */
  const forget = useCallback((c: Computer) => set(c.id, undefined), [set]);
  return { ops, run, force, check, dismiss, forget };
}
