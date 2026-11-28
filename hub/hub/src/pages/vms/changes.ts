// A VM's power changes and its delete, as one flow the VM list and a VM's own screen both use.
//
// Contract, in plain words:
//   - Seven changes, one definition each (start, shut down, power off, pause, resume, reset, delete), all under ONE lock
//     per VM: the lock VM_LOCK keyed by the VM's own id (vmLockKey). Every other change of a VM this page declares
//     (settings, ports, discs, snapshots) names the same lock and key, so while one change of a VM may have gone
//     through, no other change of that VM is sent from the Hub. The id, never the name: a later VM under the same name
//     is another VM with its own lock.
//   - A press captures its target then: the computer, the VM's id and name, and the run it had. The request, its lock,
//     its proof and its band all read that capture, never what the screen shows later.
//   - Shut down, pause, resume and start act at once. Power off, reset and delete ask first, in a dialog bound to the
//     computer and the VM id that opened it: when either is no longer what the screen shows, the dialog closes and its
//     confirm sends nothing. A press and a confirm are judged against what the screen shows NOW (its last committed
//     render), never against the render that made the handler: a handler kept from an earlier render sends nothing for
//     a VM the screen no longer shows under that name.
//   - An answer that is lost, or any 5xx, is held: never shown as done or failed, never sent again. It is freed only by
//     a fresh read that proves it (power-logic proveChange: the VM's state for power, a new run on the VM's own read
//     for a start, the VM's id gone from a whole list for delete) or by the person's Stop tracking of exactly that hold. Reset has no proof: it stays until the
//     person stops tracking it. While a hold is young the flow reads again by itself; Check again reads once more.
//   - A definite refusal (a 4xx, or a change core did not send) stays as that VM's last result until its next press or
//     until the person closes it.
import { defineMutation, heldChanges, isFramed, useChangesVersion, type HubError, type MutationDef, type Target } from '@core';
import type { OutcomeKind } from '@kit';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { vmQ, vmsQ } from './data';
import { POLL_AFTER_CHANGE_MS, POLL_FAST_MS, vmCode, type RowKind, type Vm, type VmCode } from './logic';
import { CONFIRMED_OPS, deletable, detailsOf, heldVmId, listsOf, parseIdentity, powerPlan, proveChange, REPORTED_CODES, runBound, VM_OPS, type ChangeIdentity, type VmOp } from './power-logic';
import { routes } from './routes';

/** The page that sends these changes (core's held change names it). */
const PAGE = 'vms';
/** The one lock of a VM's changes: shared by every definition that changes a VM, keyed by vmLockKey. */
export const VM_LOCK = 'vm.change';
/** The lock key of a VM: its own id. */
export const vmLockKey = (vmId: string): { vm: string } => ({ vm: vmId });

/** A press as it is sent: where, which VM (its id and name at the press) and the run it had then. */
export interface VmVars {
  readonly target: Target;
  readonly vmId: string;
  readonly name: string;
  readonly run: string | null;
}

const ROUTE = { start: routes.vmStart, stop: routes.vmStop, forceStop: routes.vmForceStop, pause: routes.vmPause, resume: routes.vmResume, reset: routes.vmReset, delete: routes.vmDelete } as const;

function define(op: VmOp): MutationDef<VmVars, unknown> {
  return defineMutation<VmVars>(ROUTE[op], {
    input: (v) => {
      if (!v || !v.target || typeof v.vmId !== 'string' || !v.vmId || typeof v.name !== 'string' || !v.name) throw new Error('vm vars');
      // Shut down always carries an empty object: the VM's own wait applies (the program refuses a missing body).
      return { target: v.target, params: { name: v.name }, ...(op === 'stop' ? { body: {} } : {}) };
    },
    lock: VM_LOCK,
    lockKey: (v) => vmLockKey(v.vmId),
    identity: (v): ChangeIdentity => ({ vm: v.vmId, name: v.name, op, run: v.run }),
    name: `vms.${op}`,
    page: PAGE,
    // Judged by the list alone: it gives each VM's state, and a deleted VM's own read answers "not there", which is no
    // fresh answer. A reset has no proof. A start is proved by this VM's own read only (it names the run), which the
    // flow's check sends for that one VM: a declared read would read every VM's detail on screen again and fail as a
    // whole when any other VM's read fails.
    ...(op === 'reset' || op === 'start'
      ? {}
      : { reads: [vmsQ], proves: (identity: unknown, answers: readonly (readonly unknown[])[]) => proveChange(identity, listsOf(answers[0]), []) }),
  });
}

/** The seven definitions, by operation. */
export const vmChange: Readonly<Record<VmOp, MutationDef<VmVars, unknown>>> = Object.fromEntries(VM_OPS.map((op) => [op, define(op)])) as Record<VmOp, MutationDef<VmVars, unknown>>;

// ── the flow ─────────────────────────────────────────────────────────────────────────

/** The VM a press is for, as the screen shows it at the press. */
export interface VmRef {
  readonly vmId: string;
  readonly name: string;
  readonly run: string | null;
  /** The VM was not created (a failed create kept in the list): its delete only removes what is left. */
  readonly neverCreated?: boolean;
}

/** A change of a VM that may have gone through. */
export interface VmHeld {
  readonly vmId: string;
  /** The computer the change was sent to (core's held change): its Check again reads that computer, never the one shown
   *  later. */
  readonly target: Target | null;
  /** This flow's own change (start, delete, …); null: another part of the page sent it (settings, a snapshot). */
  readonly id: ChangeIdentity | null;
  /** This page's power or delete change: Check again and Stop tracking act on it. False: read-only here. */
  readonly own: boolean;
  readonly hold: string | undefined;
  readonly at: number;
  /** The reason the VM program gave with an answer that still reads "may have gone through"; null: none. */
  readonly reported: VmCode | null;
}

/** The last definite answer of a press on a VM. */
export interface VmResult {
  readonly op: VmOp;
  readonly name: string;
  readonly outcome: Exclude<OutcomeKind, 'pending'>;
  readonly error?: HubError;
}

/** What the confirm dialog asks, bound to the computer and VM that opened it. */
export interface VmAsk {
  readonly op: VmOp;
  readonly vm: VmRef;
  readonly target: Target;
}

export interface VmFlow {
  /** The Hub is shown inside another page: nothing is sent. */
  readonly framed: boolean;
  readonly ask: VmAsk | null;
  /** A press: sends at once, or opens the confirm dialog (power off, reset, delete). */
  press(op: VmOp, vm: VmRef): void;
  confirm(): void;
  cancel(): void;
  readonly confirming: boolean;
  /** The dialog's last definite refusal, shown in it. */
  readonly askResult: VmResult | null;
  sending(vmId: string): boolean;
  /** The held change of a VM (this flow's own first), or null. */
  held(vmId: string): VmHeld | null;
  /** Every held change of this computer's VMs, oldest first. */
  readonly allHeld: readonly VmHeld[];
  result(vmId: string): VmResult | null;
  /** Every last result, for a screen that lists them. */
  readonly results: readonly (VmResult & { readonly vmId: string })[];
  clearResult(vmId: string): void;
  /** Reads again for a held change (never a resend). True when the read proved it. */
  check(h: VmHeld): Promise<boolean>;
  /** The person's warned Stop tracking of the hold shown. */
  dismiss(h: VmHeld): Promise<boolean>;
}

/** The reason codes of held sends, by hold token: kept outside the render so a band still says it after a remount. */
const reportedBy = new Map<string, VmCode>();

const sameTarget = (a: { project: { id: string }; container: { id: string } } | null, b: Target | null): boolean =>
  !!a && !!b && a.container.id === b.container.id && a.project.id === b.project.id;

/** A VM as the screen shows it now: its id, its run, and the actions its state offers (power-logic powerPlan). */
export interface VmShown {
  readonly vmId: string;
  readonly run: string | null;
  readonly offers: readonly VmOp[];
}

/** The VM shown under a press's name is still the one asked about: the same id, the same run, and the action is still
 *  offered. A new run under the same id (stopped and started elsewhere) is another question. A reset acts on the run
 *  itself, so it is bound only to a run the reads name: two reads that name none are not the same run. */
export const stillShown = (shown: VmShown | null | undefined, op: VmOp, vm: Pick<VmRef, 'vmId' | 'run'>): boolean =>
  !!shown && shown.vmId === vm.vmId && shown.run === vm.run && shown.offers.includes(op) && (op !== 'reset' || vm.run !== null);

/** A VM's own read as the screen shows it (`kind`: its row kind); null when it has no id (nothing can be bound to it).
 *  `offers` holds only what can be sent for it now from its state: Delete only while it does not run, and Reset or Power
 *  off of a live VM only when the read names its run (a VM whose run failed may name none, and is still powered off). */
export function shownOf(vm: Pick<Vm, 'vmId' | 'run' | 'monitorStalled'>, kind: RowKind): VmShown | null {
  if (!vm.vmId) return null;
  const stalled = vm.monitorStalled === true;
  const plan = powerPlan(kind, stalled);
  const all = plan.primary ? [plan.primary, ...plan.menu] : plan.menu;
  const offers = all.filter((op) => (op === 'delete' ? deletable(kind) : !runBound(op, kind, stalled) || vm.run !== null));
  return { vmId: vm.vmId, run: vm.run, offers };
}

/** What a question asked about a VM may act on now, judged from both reads: the VM's own read (`vm`, its state `kind`)
 *  and the list's row of the name (`listKind`; undefined: the list has not answered). The two must give the VM the same
 *  state: a Reset asked while both said Running is withdrawn (null) once either says Paused, whichever moved first. */
export function shownByBoth(vm: Pick<Vm, 'vmId' | 'run' | 'monitorStalled'>, kind: RowKind, listKind: RowKind | undefined): VmShown | null {
  return readsDisagree(kind, listKind) ? null : shownOf(vm, kind);
}
/** The one rule for "the two reads give the VM different states" (the list's row has answered and says another state
 *  than the VM's own read): the list and the VM's screen both read it, so while it holds neither sends by the VM's
 *  name and every action says it is still reading the VM, and shownByBoth withdraws an open question. */
export const readsDisagree = (kind: RowKind, listKind: RowKind | undefined): boolean => listKind !== undefined && listKind !== kind;

/** A delete seen done or proved removed the VM this screen shows: the same computer (the one the delete went to), the
 *  same name, and both reads agree the name is not another VM's: the VM shown (if its read is on screen) is the one
 *  deleted, and the list (`listed`: its rows, undefined when it has not answered or its last read failed) gives the name
 *  to no other VM. With no VM read on screen the list must have answered: a replacement under the name whose own read is
 *  still out is listed there. A delete on another computer, or of another VM under the name, leaves the screen alone. */
export function deletedHere(
  op: VmOp, vm: { vmId: string; name: string }, sentTo: Target,
  screen: { name: string; shown: Pick<Vm, 'vmId'> | null | undefined; target: Target | null; listed: readonly { name: string; vmId: string | null }[] | undefined },
): boolean {
  if (op !== 'delete' || !sameTarget(sentTo, screen.target) || vm.name !== screen.name) return false;
  if (screen.shown && screen.shown.vmId !== vm.vmId) return false;
  if (!screen.shown && screen.listed === undefined) return false;
  // A listed row under the name whose id is not given (null) may be a replacement: it keeps the screen too.
  return !(screen.listed ?? []).some((r) => r.name === vm.name && r.vmId !== vm.vmId);
}

export interface VmFlowOptions {
  /** The computer shown. */
  readonly target: Target | null;
  /** Reads the screen's reads again after an answer (`name`: the VM the answer was about). */
  readonly reread: (name?: string) => void;
  /** What each name on screen is now (undefined: no read to tell; null: no VM the screen can act on): the dialog closes
   *  when its VM is not that VM, in that run, still offering that action, and with no read to tell nothing is sent. */
  readonly present: ReadonlyMap<string, VmShown | null> | undefined;
  /** Called once a change this flow sent was seen done or proved; `target` is the computer it was sent to (captured at
   *  the press), which the screen compares with the one it shows before acting on it. */
  readonly onDone?: (op: VmOp, vm: { vmId: string; name: string }, target: Target) => void;
}

export function useVmFlow({ target, reread, present, onDone }: VmFlowOptions): VmFlow {
  const version = useChangesVersion();
  const framed = isFramed();
  const [ask, setAsk] = useState<VmAsk | null>(null);
  const [askResult, setAskResult] = useState<VmResult | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [out, setOut] = useState<ReadonlySet<string>>(new Set());
  const [results, setResults] = useState<Readonly<Record<string, VmResult>>>({});
  const inFlight = useRef(new Set<string>());
  // Moves when a held send's reason is noted, so the bands read it.
  const [noted, setNoted] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  // A completion reaches the screen only while it is mounted: an answer or a Check again that lands after the person
  // left calls nothing (the closure kept from its last render would act on a screen no longer shown).
  const live = useRef(false);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const completed = useCallback((op: VmOp, vm: { vmId: string; name: string }, to: Target) => { if (live.current) done.current?.(op, vm, to); }, []);

  // The held changes of this computer's VMs (any part's), read again whenever core's registry moves.
  const allHeld = useMemo((): VmHeld[] => {
    const rows: VmHeld[] = [];
    for (const h of heldChanges(VM_LOCK)) {
      if (!sameTarget(h.target, target)) continue;
      const vmId = heldVmId(h.identity);
      if (!vmId) continue;
      const id = parseIdentity(h.identity);
      const own = id !== null && vmChange[id.op].heldBy(h) === 'self';
      rows.push({ vmId, target: (h.target as Target | null) ?? null, id: own ? id : null, own, hold: h.hold, at: h.at, reported: (own && h.hold && reportedBy.get(h.hold)) || null });
    }
    return rows.sort((a, b) => a.at - b.at);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is core's held-change signal, noted the reasons'
  }, [version, noted, target?.container.id, target?.project.id]);
  const held = useCallback((vmId: string) => allHeld.find((h) => h.vmId === vmId && h.own) ?? allHeld.find((h) => h.vmId === vmId) ?? null, [allHeld]);

  const mark = useCallback((vmId: string, on: boolean) => {
    if (on) inFlight.current.add(vmId);
    else inFlight.current.delete(vmId);
    setOut((s) => { const n = new Set(s); if (on) n.add(vmId); else n.delete(vmId); return n; });
  }, []);
  const setResult = useCallback((vmId: string, r: VmResult | null) => {
    setResults(({ [vmId]: _, ...rest }) => (r ? { ...rest, [vmId]: r } : rest));
  }, []);

  // What the screen shows now: kept from its last committed render, so a handler made by an earlier render still judges
  // against it.
  const shownNow = useRef({ target, present });
  useLayoutEffect(() => { shownNow.current = { target, present }; }, [target, present]);

  /** Sends one change, once, for the VM and computer captured at the press. */
  const send = useCallback(async (op: VmOp, vm: VmRef, to: Target): Promise<VmResult | 'pending' | 'busy'> => {
    if (framed || inFlight.current.has(vm.vmId) || allHeld.some((h) => h.vmId === vm.vmId)) return 'busy';
    mark(vm.vmId, true);
    setResult(vm.vmId, null);
    const r = await vmChange[op].run({ target: to, vmId: vm.vmId, name: vm.name, run: vm.run }).finally(() => mark(vm.vmId, false));
    // The screen's reads again only while it still shows the computer the change went to.
    if (sameTarget(to, shownNow.current.target)) reread(vm.name);
    if (r.outcome === 'pending') {
      const code = vmCode(r.error);
      if (r.hold && code && REPORTED_CODES.includes(code)) { reportedBy.set(r.hold, code); setNoted((n) => n + 1); }
      return 'pending';
    }
    if (r.outcome === 'done') completed(op, { vmId: vm.vmId, name: vm.name }, to);
    return { op, name: vm.name, outcome: r.outcome, ...(r.error ? { error: r.error } : {}) };
  }, [framed, allHeld, mark, reread, setResult, completed]);
  /** The press or dialog still names what the screen shows: the same computer, and the same VM under that name. */
  const bound = useCallback((a: VmAsk): boolean => {
    const now = shownNow.current;
    if (!sameTarget(a.target, now.target) || !sameTarget(a.target, target)) return false;
    // No read to tell what the name holds (undefined) binds nothing.
    return stillShown(present?.get(a.vm.name), a.op, a.vm) && stillShown(now.present?.get(a.vm.name), a.op, a.vm);
  }, [target, present]);
  useEffect(() => {
    if (ask && !confirming && !bound(ask)) { setAsk(null); setAskResult(null); }
  }, [ask, confirming, bound]);

  const press = useCallback((op: VmOp, vm: VmRef) => {
    if (!target || framed) return;
    setAskResult(null);
    // A press for a VM the screen no longer shows under that name opens nothing and sends nothing.
    if (!bound({ op, vm, target })) return;
    if (CONFIRMED_OPS.includes(op)) { setAsk({ op, vm, target }); return; }
    void send(op, vm, target).then((r) => { if (typeof r === 'object' && r.outcome !== 'done') setResult(vm.vmId, r); });
  }, [target, framed, bound, send, setResult]);

  const confirm = useCallback(() => {
    if (!ask || confirming) return;
    const a = ask;
    // The screen moved on from what the dialog asked about: nothing is sent.
    if (!bound(a)) { setAsk(null); return; }
    setConfirming(true);
    setAskResult(null);
    void send(a.op, a.vm, a.target).then((r) => {
      setConfirming(false);
      // A definite refusal stays in the dialog, where the person reads it. Done, held (the band shows it) or refused by
      // a hold: the dialog closes.
      if (typeof r === 'object' && r.outcome !== 'done') { setAskResult(r); return; }
      setAsk(null);
    });
  }, [ask, confirming, bound, send]);

  const cancel = useCallback(() => { if (!confirming) { setAsk(null); setAskResult(null); } }, [confirming]);

  // The captured send: the computer it went to (core's held change), its VM and run, never what the screen shows now.
  const varsOf = (h: VmHeld): VmVars | null => (h.own && h.id && h.target ? { target: h.target, vmId: h.id.vm, name: h.id.name, run: h.id.run } : null);

  const check = useCallback(async (h: VmHeld) => {
    const vars = varsOf(h);
    const hold = h.hold;
    if (!vars || !h.id || !hold || h.id.op === 'reset') return false;
    // One read of the captured computer, sent now: a read already out may have been asked before the change, so it is
    // never taken for this one (core readFresh). A failed, cancelled or cache-only read proves nothing. A start is
    // proved by the VM's own read (it names the run), every other change by the whole list. The proof frees exactly
    // the hold shown (complete(vars, hold)): a hold dismissed or replaced meanwhile is never taken as proved.
    let proved = false;
    if (h.id.op === 'start') {
      const got = await vmQ.readFresh({ name: h.id.name, target: vars.target }).catch(() => null);
      proved = !!got && proveChange(h.id, [], detailsOf([got.data])) === 'applied';
    } else {
      const got = await vmsQ.readFresh(vars.target).catch(() => null);
      proved = !!got && proveChange(h.id, listsOf([got.data]), []) === 'applied';
    }
    const ok = proved && (await vmChange[h.id.op].complete(vars, hold));
    if (ok) {
      if (h.hold) reportedBy.delete(h.hold);
      completed(h.id.op, { vmId: h.id.vm, name: h.id.name }, vars.target);
      // The screen's reads again only while it still shows the computer the change went to.
      if (sameTarget(vars.target, shownNow.current.target)) reread(h.id.name);
    }
    return ok;
  }, [reread, completed]);

  const dismiss = useCallback(async (h: VmHeld) => {
    const vars = varsOf(h);
    if (!vars || !h.id || !h.hold) return false;
    const ok = await vmChange[h.id.op].dismiss(vars, h.hold);
    if (ok) reportedBy.delete(h.hold);
    if (sameTarget(vars.target, shownNow.current.target)) reread(h.id.name);
    return ok;
  }, [reread]);

  // A young hold with a proof is read again by the flow itself, at the fast pace, until it is proved or a minute old:
  // after that only the person's Check again reads.
  const young = allHeld.filter((h) => h.own && h.id && h.id.op !== 'reset');
  const youngKey = young.map((h) => `${h.hold ?? ''}@${h.at}`).join('|');
  const checkRef = useRef(check);
  checkRef.current = check;
  const youngRef = useRef(young);
  youngRef.current = young;
  useEffect(() => {
    if (!youngKey) return undefined;
    const timer = setInterval(() => {
      for (const h of youngRef.current) if (Date.now() - h.at < POLL_AFTER_CHANGE_MS) void checkRef.current(h);
    }, POLL_FAST_MS);
    return () => clearInterval(timer);
  }, [youngKey]);

  const resultRows = useMemo(() => Object.entries(results).map(([vmId, r]) => ({ ...r, vmId })), [results]);
  return {
    framed, ask, askResult, confirming, press, confirm, cancel, allHeld, held, check, dismiss,
    sending: (vmId) => out.has(vmId),
    result: (vmId) => results[vmId] ?? null,
    results: resultRows,
    clearResult: (vmId) => setResult(vmId, null),
  };
}
