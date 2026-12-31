// What a "..." of a computer opens, wherever the row stands: one menu, one set of questions, one place that says what came of it.
// The shell draws this beside the page the first time a "..." is pressed (shell/rowActions), so it outlives the list and the page
// the press came from. Every action names its computer by id; none reads "the current one".
import { capture, chooseComputer, isGone, readBeforeSend, refreshComputerLists, restartedSince, restartSilent, restartView, subscribeRestart, useCan, useComputersAll, useSettling, type Ctx } from '@core';
import { ActionMenu, closeToast, errorSentence, showErrorToast, showToast, useGo, useStrings, type OutcomeKind } from '@kit';
import { SR_ONLY } from '@kit/controls/SrOnly';
import { quick } from '@kit/quick/ask';
import { infoOf } from '@kit/states/errorDetails.pure';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { placeWait, useAllProjects, useCaps, useComputers, useCurrentComputerId, usePlaceServers, useProjects, useProjectsById, useRealms } from '../data';
import { links } from '../links';
import { allows, allowedOps, bucket, canForceStop, missingProjectIds, selOf, type Op } from '../logic';
import { MakeDefaultConfirm, DefaultDelete, useDeleteGate } from '../parts/DefaultSwitch';
import { DeleteComputer, RenameDialog, StopConfirm } from '../parts/Dialogs';
import { CopyDrawer, RealmsDrawer, SshDrawer } from '../parts/Drawers';
import { noStartReason, type ComputerAction } from '../parts/menu';
import { isOut, triedOp, useLifecycleOps } from '../parts/ops';
import { asUnknown } from '../parts/runner';
import { useOut } from '../parts/useOut';
import { useDropSnapshot, useSnapshots, useTakeSnapshot } from '../snapshots/data';
import { canTakeNow, defaultSnapName, freeName } from '../snapshots/logic';
import page from '../strings.en.json';
import type { Computer } from '../types';
import { useComputerEntries } from './entries';
import { RealmsHere, useNewRealm } from './RealmsHere';
import strings from './strings.en.json';
import { Together } from './Together';

/** Snapshots on their way at the same time; the others wait for a place. */
const AT_ONCE = 3;
/** A change's refusal as a toast reads it: its code and facts, never the API's own message. */
const refused = ({ outcome, code, ...facts }: { outcome: string; code?: string | undefined }) => ({ outcome, error: { code, ...facts } });
type Window = { kind: 'stop' | 'restart' | 'force-stop'; c: Computer; /** The account and realm its question was opened in. */ from: Ctx }
  | { kind: 'rename' | 'realmsHere' | 'realms' | 'ssh' | 'copy' | 'makeDefault'; c: Computer }
  | { kind: 'delete'; c: Computer; guided?: boolean }
  | { kind: 'defaultDelete'; c: Computer; n: number; refused?: string };

/** `closed` is for the loader (shell/rowActions): nothing is asked for, so code that did not arrive is tried again with the next press. */
export function QuickHost(_: { closed?: boolean }) {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const go = useGo();
  // Another kind of thing (`of`) has a host of its own.
  const asked = useSyncExternalStore(quick.subscribe, quick.menu, quick.menu);
  const menu = asked?.of ? null : asked;
  const todo = useSyncExternalStore(quick.subscribe, quick.todo, quick.todo);
  // While the menu closes, it still says whose it was.
  const [shown, setShown] = useState(menu);
  useEffect(() => { if (menu) setShown(menu); }, [menu]);
  const about = menu ?? shown;
  const anchor = useRef<Element | null>(null);
  anchor.current = about?.at ?? null;
  const [more, setMore] = useState(0);
  const [win, setWin] = useState<Window | null>(null);
  const close = useCallback(() => setWin(null), []);
  const openings = useRef(0);
  // What shows where the action was and has no message of its own is read out.
  const [said, setSaid] = useState('');

  const all = useComputersAll();
  // The page's own read is what its cards show; the shell's list stands in until it answered, so the menu opens at once.
  const own = useComputers();
  // A deleted computer is left out at once, also while a list still has it (core/settling.ts).
  const settling = useSettling();
  const rows = useMemo(() => {
    const first = own.data ?? [], ids = new Set(first.map((c) => c.id));
    return [...first, ...((all.rows ?? []) as unknown as readonly Computer[]).filter((c) => !ids.has(c.id))].filter((c) => !isGone(c));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `settling`: what isGone reads
  }, [own.data, all.rows, settling]);
  // Each part with the time of its own read: a later page is not as old as the first one.
  const walked = useMemo(() => ({ rows: (all.rows ?? []) as unknown as readonly Computer[], at: Date.now() }), [all.rows]);
  const lists = useMemo(() => {
    const first = own.data ?? [], ids = new Set(first.map((c) => c.id));
    return [{ rows: first, at: own.dataUpdatedAt }, { rows: walked.rows.filter((c) => !ids.has(c.id)), at: walked.at }];
  }, [own.data, own.dataUpdatedAt, walked]);
  // Whether it can be said of a computer that it is there or not: it is found, or no more pages are being read.
  const known = (id: string) => rows.some((r) => r.id === id) || (!all.loading && !all.more);
  const whole = !!all.rows && !all.failed && !all.capped;
  const lacks = () => t(whole ? 'gone' : 'unlisted');
  const reload = useCallback(() => refreshComputerLists(capture().account ?? null, Date.now() + 1), []);
  const lifecycle = useLifecycleOps(reload, lists);
  const caps = useCaps();
  const maySeeAccess = useCan('resources.proxy_aliases');
  const currentId = useCurrentComputerId();
  // The realm's projects can lack the one of this computer: it is read by its id, as on the Computers page.
  const c = about?.computer ? rows.find((r) => r.id === about.computer) : undefined;
  const listed = useProjects().data;
  const missing = useProjectsById(missingProjectIds(listed, c ? [c] : [])).flatMap((q) => q.data ?? []);
  const projects = listed && missing.length ? [...listed, ...missing] : listed;
  const realms = useRealms();
  const newRealm = useNewRealm();
  const gateOf = useDeleteGate(projects);
  const out = useOut();
  const drop = useDropSnapshot();

  // A change sent from here is told here, its end too: no page has to be open for it. `open`: the message that it is not known yet;
  // it goes once it is known.
  type Sent = { c: Computer; op: Op; /** When it was pressed, and in which account and realm. */ at: number; who: string | null; from: Ctx; /** The message that its end is not known. It stands until the computer is seen where it should be. */ open?: string; /** The message that it goes on. */ going?: string;
    /** Its answer was lost, or its restart was watched and never seen: the message stays. */ lost?: boolean; /** It ran, and its restart was watched when it was sent. */ watched?: boolean; /** Core was seen to hold it. */ held?: boolean; /** Since when it is not held any more. */ freed?: number };
  const sent = useRef(new Map<string, Sent>());
  const track = (next: Sent) => {
    // Pressed again while the one before was not known yet: its message goes, the new one speaks for the computer.
    const old = sent.current.get(next.c.id);
    for (const message of [old?.open, old?.going]) if (message) closeToast(message);
    sent.current.set(next.c.id, next);
    again();
  };
  const [, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => subscribeRestart(again), []);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    const all = sent.current;
    // Signed out, or another account: nothing of this one stays on the screen.
    return () => { here.current = false; for (const { open, going } of all.values()) for (const message of [open, going]) if (message) closeToast(message); };
  }, []);
  // `from`: where it was pressed. An answer that comes after a switch of realm has no way to a computer of the realm left.
  const lookAt = (c: Computer, from: Ctx) =>({ from, label: t('maybe.look', { name: c.name }), onAction: () => go(links.item(selOf(c))) });
  const maybe = (c: Computer, from: Ctx) => showToast({ tone: 'unknown', title: t('maybe', { name: c.name }), body: t('maybe.body'), action: lookAt(c, from) });
  // A list that shows this computer's buttons says a refusal itself (quick.fail): no message beside it then.
  const waits = (c: Computer, op: Op, from: Ctx) => { if (!quick.fail(c.id, tp('menu.lifecycleWait'))) showToast({ tone: 'error', title: t(`not.${op}`, { name: c.name }), body: tp('menu.lifecycleWait'), action: lookAt(c, from) }); };
  const run = async (c: Computer, op: Op, follow = false, from = capture()) => {
    if (op !== 'force-stop' && isOut(lifecycle.ops[c.id])) return void waits(c, op, from);
    const press = { c, op, at: Date.now(), who: from.account ?? null, from };
    const going = showToast({ tone: 'info', title: t(`did.${op}`, { name: c.name }) });
    const sending = op === 'force-stop' ? lifecycle.force(c) : lifecycle.run(c, op, follow);
    // Also by a watch that was there before this press: that one can end with the restart before.
    const watched = op === 'restart' && bucket(c.status) === 'running' && restartView(c.id).at === 'working';
    const end = await sending;
    if (here.current && end.outcome === 'done') return track({ ...press, going, watched });
    closeToast(going);
    if (!here.current || end.outcome === 'stale') return;
    if (end.outcome === 'none') waits(c, op, from);
    else if (end.outcome === 'pending') {
      // The message keeps the way to look, and goes once it is known; an open list covers it, so it says it too.
      quick.fail(c.id, t('maybe', { name: c.name }));
      track({ ...press, open: maybe(c, from), lost: true });
    }
    else if (!quick.fail(c.id, errorSentence(infoOf({ outcome: end.outcome, error: { code: end.code, ...end.facts } })))) showErrorToast(t(`not.${op}`, { name: c.name }), { outcome: end.outcome, error: { code: end.code, ...end.facts } }, { pendingTitle: t('maybe', { name: c.name }), retry: lookAt(c, from), check: lookAt(c, from) });
  };
  useEffect(() => {
    for (const [id, press] of sent.current) {
      const { c, op, open, going } = press;
      // Another account, or the computer is deleted: nothing of this press is told any more.
      if ((capture().account ?? null) !== press.who || isGone(c)) {
        for (const message of [open, going]) if (message) closeToast(message);
        sent.current.delete(id);
        continue;
      }
      const now = lifecycle.ops[id];
      const row = rows.find((r) => r.id === id);
      const reached = row && bucket(row.status) === (op === 'stop' || op === 'force-stop' ? 'stopped' : 'running');
      if (open) {
        if (now?.kind === 'pending') press.held = true;
        const back = op === 'restart' && restartedSince(id, press.at);
        // A list without it (another realm's) says nothing about it, unless it was deleted.
        if (!back && (now?.kind === 'pending' || now?.kind === 'busy' || (!row && !isGone(c)))) continue;
        // A restart that may not have happened shows "running" either way: it is claimed only when it was seen, or when the computer
        // did not run before.
        const claimed = back || (reached && (op !== 'restart' || bucket(c.status) !== 'running'));
        if (!claimed) {
          // Its held change was let go: a list read after that has the last word on a stop or start, a restart never shows in one.
          if (press.held) press.freed ??= Date.now();
          const read = lists.find((l) => l.rows.some((r) => r.id === id))?.at ?? 0;
          const letGo = press.freed !== undefined && (op === 'restart' || read > press.freed);
          // Nobody watches this restart any more, and the computer runs.
          const unwatched = op === 'restart' && !press.lost && reached && !['working', 'slow'].includes(restartView(id).at);
          if (!letGo && !unwatched) continue;
        }
        closeToast(open);
        quick.known(id);
        sent.current.delete(id);
        // Not seen: the message goes, and nothing is claimed.
        if (claimed) showToast({ tone: 'ok', title: t(`done.${op}`, { name: c.name }) });
        continue;
      }
      if (now?.kind === 'busy' && !now.late) continue;
      // Another realm's list is still being read: it can say nothing yet.
      if (!row && !known(id)) continue;
      // A restart is followed whatever realm is shown: seen back it is over, and one still followed is waited for.
      const seen = !row && op === 'restart' && restartedSince(id, press.at);
      if (!row && op === 'restart' && !seen && restartView(id).at === 'working') continue;
      const keepOpen = (lost = false) => { if (going) closeToast(going); quick.fail(id, t('maybe', { name: c.name })); sent.current.set(id, { c, op, at: press.at, who: press.who, from: press.from, open: maybe(c, press.from), lost }); };
      if (!seen && (row ? now?.late : !isGone(c))) { keepOpen(); continue; }
      // A restart is over when the computer answers again, not when the list says "running": it said so all along.
      const silent = op === 'restart' && (restartSilent(id) || restartView(id).at === 'slow');
      if (row && !silent && ((op === 'restart' && restartView(id).at === 'working') || bucket(row.status) === 'starting')) continue;
      // Silent, or in a state nobody asked for (failed): it can still get there.
      if (row && (silent || !reached || now)) { keepOpen(); continue; }
      // Nobody watches it any more and it was not seen back: "running" in the list is no proof.
      if (row && press.watched && !restartedSince(id, press.at)) { keepOpen(true); continue; }
      sent.current.delete(id);
      if (going) closeToast(going);
      quick.known(id);
      if (row || seen) showToast({ tone: 'ok', title: t(`done.${op}`, { name: c.name }) });
    }
  });

  const onGet = (server?: string) => go(server ? links.createOn(server) : links.get);
  const guided = (c: Computer, refused?: string) => setWin({ kind: 'defaultDelete', c, n: ++openings.current, ...(refused ? { refused } : {}) });
  const onAction = (c: Computer, a: ComputerAction) => {
    if (a === 'start' || a === 'resume') { if (!isOut(lifecycle.ops[c.id])) run(c, a, true); }
    else if (a === 'stop' || a === 'restart') { if (!isOut(lifecycle.ops[c.id])) setWin({ kind: a, c, from: capture() }); }
    else if (a === 'makeCurrent') { if (chooseComputer(c)) setSaid(tp('said.current', { name: c.name })); }
    else if (a === 'logs') out.logsOf(selOf(c));
    else if (a === 'snapshot') go(`${links.item(selOf(c))}&tab=backups&take=1`);
    else if (a === 'delete') {
      const gate = gateOf(c);
      if (gate.kind === 'guided') guided(c);
      else if (gate.kind === 'plain') setWin({ kind: 'delete', c });
    } else if (a === 'realms') {
      // No realm yet: the one thing to do is to make one.
      if (realms?.length === 0 && newRealm) newRealm();
      else setWin({ kind: 'realmsHere', c });
    } else if (a === 'force-stop') setWin({ kind: a, c, from: capture() });
    else if (a !== 'openTerminal' && a !== 'copyTerminal') setWin({ kind: a, c });
  };
  const entries = useComputerEntries({
    caps, ops: lifecycle.ops, currentId, projects, realms, onAction,
    onSnapshot: (c) => quick.ask('snapshot', [c.id]),
    ...(maySeeAccess ? { onAccess: (c: Computer) => go(`${links.item(selOf(c))}&tab=connect`) } : {}),
  });

  const undo = (c: Computer, name: string, from: Ctx) => async () => {
    const r = await drop.mutateAsync({ id: c.id, name }).then(asUnknown).catch(() => null);
    if (!here.current || r?.outcome === 'stale') return;
    const look = { from, label: t('look'), onAction: () => go(`${links.item(selOf(c))}&tab=backups`) };
    if (r?.outcome === 'done') showToast({ tone: 'ok', title: t('undone', { name: c.name }) });
    else if (r?.outcome === 'failed' || r?.outcome === 'not_sent') showErrorToast(t('undo.failed', { name: c.name }), refused(r), { pendingTitle: t('undo.open', { name: c.name }), retry: look, check: look });
    else showToast({ tone: 'unknown', title: t('undo.open', { name: c.name }), action: look });
  };

  // One question at a time. One whose window was closed goes on behind it, so the next is asked at once.
  const [behind, setBehind] = useState<ReadonlySet<number>>(new Set());
  const groups = todo.filter((x) => x.act !== 'snapshot' && !x.alone && (x.act !== 'start' || x.ids.length > 1));
  const several = groups.filter((x) => behind.has(x.n) || x === groups.find((g) => !behind.has(g.n)));
  const starts = todo.filter((x) => x.act === 'start' && x.ids.length === 1);
  useEffect(() => {
    for (const ask of starts) {
      if (!ask.ids.every(known)) continue;
      quick.done(ask.n);
      for (const id of ask.ids) {
        const c = rows.find((r) => r.id === id);
        const op = c && allowedOps(c, caps).find((o) => o === 'start' || o === 'resume');
        if (c && (op || isOut(lifecycle.ops[id]))) void run(c, op ?? 'start', true, ask.from);
        else if (!c) showToast({ tone: 'error', title: lacks(), action: { from: ask.from, label: t('all.look'), onAction: () => go(links.list) } });
        else if (!quick.fail(id, noStartReason(c, tp))) showToast({ tone: 'error', title: t('not.start', { name: c.name }), body: noStartReason(c, tp), action: lookAt(c, ask.from) });
      }
      ask.sent?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- each ask is sent once, by its number
  }, [starts.map((x) => `${x.n}${x.ids.every(known)}`).join()]);
  // A stop or restart pressed at the computer itself: the same one question as from its menu.
  const lone = todo.find((x) => x.alone);
  useEffect(() => {
    const id = lone?.ids[0];
    if (!lone || id === undefined || !known(id) || (lone.act !== 'stop' && lone.act !== 'restart')) return;
    quick.done(lone.n);
    const c = rows.find((r) => r.id === id);
    if (!c) showToast({ tone: 'error', title: lacks(), action: { from: lone.from, label: t('all.look'), onAction: () => go(links.list) } });
    else if (isOut(lifecycle.ops[id])) waits(c, lone.act, lone.from);
    else setWin({ kind: lone.act, c, from: lone.from });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- each is asked once, by its number
  }, [lone && `${lone.n}${known(lone.ids[0] ?? '')}`]);
  // One at a time for each computer: the second reads the list with the first in it.
  const takes = todo.filter((x) => x.act === 'snapshot').flatMap((ask) => ask.ids.map((id) => ({ ask, id }))).filter((x, i, xs) => xs.findIndex((y) => y.id === x.id) === i);

  const note = about?.computer && !c ? (known(about.computer) ? lacks() : t('reading')) : undefined;
  const items = about?.items ? about.items() : c ? entries.menuOf(c, { all: more === about?.n, onMore: () => setMore(about?.n ?? 0), own: about?.own }) : [{ id: 'note', label: note ?? '', isDisabled: true, onAction: () => undefined }];
  const of = <K extends Window['kind']>(kind: K) => (win?.kind === kind ? win.c : null);
  // The question about one computer is about the computer as it is now: one that left the list, or whose state or rights no longer
  // allow the change, or that has another change out, closes it. Before the first list the opened row stands.
  const stops = win?.kind === 'stop' || win?.kind === 'restart' || win?.kind === 'force-stop' ? win : null;
  const stopRow = stops && (rows.find((r) => r.id === stops.c.id) ?? (known(stops.c.id) ? undefined : stops.c));
  const mayStop = !!stops && !!stopRow && (stops.kind === 'force-stop' ? canForceStop(stopRow, caps, triedOp(lifecycle.ops[stopRow.id])) : allowedOps(stopRow, caps).includes(stops.kind) && !isOut(lifecycle.ops[stopRow.id]));
  const stopGone = stops !== null && !mayStop;
  useEffect(() => {
    if (!stopGone || !stops) return;
    showToast({ tone: 'error', title: t(`not.${stops.kind}`, { name: stops.c.name }), body: t('all.moved'), action: { from: stops.from, label: t('all.look'), onAction: () => go(links.list) } });
    close();
  }, [stopGone]); // eslint-disable-line react-hooks/exhaustive-deps -- said once
  return (
    <>
      <span className={SR_ONLY} role="status" /* role: the switch shows at the row, away from the focus */>{said}</span>
      {about && <ActionMenu trigger={null} anchor={anchor} placement={about.at.closest('[data-hub-sidebar]') ? 'end top' : 'bottom end'} isOpen={menu !== null} onOpenChange={(o) => { if (!o) { if (!quick.menu()?.of) quick.closeMenu(); setMore(0); } }}
        label={t('actions', { name: about.name })} about={{ name: about.name, ...(about.mark ? { mark: about.mark } : {}) }} items={items} />}
      {takes.slice(0, AT_ONCE).map(({ ask, id }) => <TakeOne key={`${ask.n}.${id}`} c={rows.find((r) => r.id === id)} ready={known(id)} lacks={lacks} from={ask.from}
        onTaken={(done, name) => showToast({ tone: 'ok', title: t('taken', { name: done.name }), body: t('taken.as', { snapshot: name }), action: { from: ask.from, label: t('undo'), onAction: undo(done, name, ask.from) } }, 10_000)}
        onEnd={() => { quick.ended(ask.n, id); }} />)}
      {several.map(({ n, act, ids, sent: onSent, from }) => act !== 'snapshot' && <Once key={n} ready={ids.every(known)}>{() => <Together act={act} from={from} asked={ids.flatMap((id) => rows.find((r) => r.id === id) ?? [])} lacking={ids.filter((id) => !rows.some((r) => r.id === id)).length} whole={whole} live={rows} known={known}
        caps={caps} ops={lifecycle.ops} run={lifecycle.run} onSent={onSent} onBehind={() => setBehind((x) => new Set(x).add(n))} onEnd={() => quick.done(n)} />}</Once>)}
      <StopConfirm c={mayStop && stopRow ? stopRow : null} op={stops?.kind ?? 'stop'} onClose={close} onConfirm={(x) => { if (stops) void run(x, stops.kind, true); }} />
      <RenameDialog c={of('rename')} onClose={close} onDone={() => void reload()} />
      {win?.kind === 'realmsHere' && <RealmsHere key={win.c.id} c={win.c} at={anchor} realms={realms} onClose={close} onDone={() => void reload()} onWhole={() => setWin({ kind: 'realms', c: win.c })} />}
      <RealmsDrawer c={of('realms')} realms={realms} onClose={close} onDone={() => void reload()} />
      <SshDrawer c={of('ssh')} canChange={allows(caps, 'sshKey')} onClose={close} onDone={reload} />
      <MakeDefaultConfirm c={of('makeDefault')} onClose={close} />
      <DeleteComputer c={of('delete')} onClose={close} onDone={() => { if (win) showToast({ tone: 'ok', title: t('done.delete', { name: win.c.name }) }); void reload(); }} onStale={() => void reload()} {...(allows(caps, 'create') ? { onGet } : {})} {...(win?.kind === 'delete' && win.guided ? { onRefused: guided } : {})} />
      {win?.kind === 'defaultDelete' && <DefaultDelete key={`${win.c.id}:${win.n}`} c={win.c} opening={win.n} {...(win.refused ? { refused: win.refused } : {})} onClose={close} onDelete={(x) => setWin({ kind: 'delete', c: x, guided: true })} {...(allows(caps, 'create') ? { onGet } : {})} />}
      {win?.kind === 'copy' && <CopyOne c={win.c} onClose={close} onDone={() => void reload()} />}
    </>
  );
}

/** Drawn from the first moment it can be, and kept: another realm's list that is still being read takes nothing away. */
function Once({ ready, children }: { ready: boolean; children: () => ReactNode }) {
  const [began, setBegan] = useState(ready);
  if (ready && !began) setBegan(true);
  return began || ready ? children() : null;
}

/** One snapshot, named by its date, sent once: its computer's list is read first, so the name is free and a lost answer can be
 *  told from a refusal. */
function TakeOne({ c, ready, lacks, from, onTaken, onEnd }: { c: Computer | undefined; ready: boolean; /** Why it is not there, in words. */ lacks: () => string; /** Where it was pressed: it may have waited for its turn since. */ from: Ctx; onTaken: (c: Computer, name: string) => void; onEnd: () => void }) {
  const t = useStrings(strings);
  const go = useGo();
  const list = useSnapshots(c?.id, false);
  const take = useTakeSnapshot();
  const began = useRef(false);
  // Signed out meanwhile: nothing of that account is told any more.
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  useEffect(() => {
    if (began.current || !ready) return;
    began.current = true;
    const work = async () => {
      if (!c) return void showToast({ tone: 'error', title: lacks(), action: { from, label: t('all.look'), onAction: () => go(links.list) } });
      let going: string | undefined;
      const settle = () => { if (going) closeToast(going); };
      const look = { from, label: t('look'), onAction: () => go(`${links.item(selOf(c))}&tab=backups`) };
      const failed = (body?: string) => { settle(); if (here.current) showToast({ tone: 'error', title: t('failed', { name: c.name }), ...(body ? { body } : {}), action: look }); };
      if (!canTakeNow(c.status) || c.server_expired) return void failed(c.server_expired ? t('snapshot.expired') : undefined);
      going = showToast({ tone: 'info', title: t('taking', { name: c.name }) });
      const now = (await readBeforeSend(list.refetch))?.data;
      if (!now?.complete) return void failed(t('unread'));
      if (now.max !== null && now.count >= now.max) return void failed(t('full', { count: now.max }));
      const name = freeName(defaultSnapName(), now.items);
      const r = await take.mutateAsync({ id: c.id, name, fresh: true }).then(asUnknown).catch(() => null);
      const outcome: OutcomeKind = r?.outcome ?? 'pending';
      settle();
      if (!here.current) return;
      if (outcome === 'done') onTaken(c, name);
      else if (outcome === 'pending') showToast({ tone: 'unknown', title: t('open', { name: c.name }), body: t('open.body'), action: look });
      else if (outcome !== 'stale' && r) showErrorToast(t('failed', { name: c.name }), refused(r), { pendingTitle: t('open', { name: c.name }), retry: look, check: look });
    };
    void work().finally(onEnd);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sent once
  }, [ready]);
  return null;
}

/** The copy window reads the servers when it opens: a plan bought a moment ago is there. */
function CopyOne({ c, onClose, onDone }: { c: Computer; onClose: () => void; onDone: () => void }) {
  const first = useProjects();
  const projects = useAllProjects(first.data, true);
  const place = usePlaceServers();
  const refetch = place.refetch;
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    let live = true;
    const done = () => { if (live) setFresh(true); };
    const late = setTimeout(done, placeWait.ms);
    void refetch().finally(done);
    return () => { live = false; clearTimeout(late); };
  }, [refetch]);
  return <CopyDrawer c={c} projects={projects.rows} projectsMore={projects.more} projectsError={first.isError ? (first.error ?? true) : undefined} projectsBusy={first.isFetching} onProjectsRetry={() => void first.refetch()}
    servers={fresh ? place.data : undefined} serversError={place.isError} serverError={place.error} onServersRetry={() => void refetch()} onClose={onClose} onDone={onDone} />;
}
