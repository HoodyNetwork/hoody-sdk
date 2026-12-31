// The launcher's state and actions for one computer: Open (send once), Stop, Check, Restart, Forget or Dismiss, and
// the dialogs they ask through. One hook for every place that launches apps (the Programs Apps tab, a Board tile's
// Launch an app step), so the unknown-outcome rules are written once:
//   - One request per press. A second Open of an app while a copy of it is starting or unknown is held: the
//     store is read (not the render), and the store and the recent list are module state, so a launch from the
//     Board holds an Open of the same app on Programs and the other way round.
//   - An outcome that may have gone through is "unknown" with Check, never failed; only a warned Dismiss lifts it.
//   - Options' hidden values, the share note and the confirms close on an account, realm or computer switch.
//   - A Files launch (a marked row) starts again only through recoveryFor: with its plan, a
//     new claim; without one (a reload), only Open again from Files, which stops and sends nothing. Restart checks
//     the plan, the exec permission and that the row is not held before anything is stopped; every exit before the
//     new launch drops what the plan claimed (unsent cleanup).
//   - A row whose terminal may still be open (a leftover, live.ts) offers Remove: only that terminal's DELETE; the row
//     goes once it is proven closed, else it stays with a note. Its menu's Remove from this list is the same Remove.
// The place decides where things show: `nav` says which row is selected, what happens once a launch is listed or
// held, and how to show Find for a word.
import { can, useCore, type Target } from '@core';
import { showToast, useShellData, useStrings } from '@kit';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LIVE, useCheckApp, useForgetApp, useLaunchComputer, useOpenApp, useOpenApps, useRestartApp, useStopApp } from '../data';
import { type Action, type Item, type OpenApp, candidateOf, canRetry, heldOpen, marked, openMatches, savedCandidate, unresolved } from '../logic';
import { itemFor, liveAck, liveAcked, liveCheck, liveForget, liveHeld, liveOpen, liveRemove, liveRemoveHold, liveRestart, liveStop, liveUndoable, recoveryFor, relistStored, useLiveApps, type OpenOpts, type RecoverAt } from '../parts/live';
import { merge, ops, useOps } from '../parts/ops';
import { sourceWord } from '../parts/words';
import { apartOf, baseName, keepsApart, takenOn } from './apart';
import strings from '../strings.en.json';

export interface AppsNav {
  /** The selected row's key, if any. */
  selected?: string | undefined;
  select: (key: string | undefined, o?: { replace?: boolean }) => void;
  /** A launch was listed under `key` (it may still be going through). */
  onListed?: (key: string) => void;
  /** An Open was held by row `key`, a copy of the same app not read back yet. */
  onHeld?: (key: string) => void;
  /** Shows Find, with `q` typed in when given. */
  showFind?: (q?: string) => void;
  /** Shows the apps open now, in the list of the page ("See open apps"). */
  showOpen?: () => void;
  /** A place with no list of its own (the small launcher): shows a row that didn't open there, with its reason. See open
   *  apps and Switch to it do this there. */
  follow?: (key: string) => void;
  /** Opens Files on the row's computer: the only way to start a Files launch again without its plan. */
  openFiles?: (r: OpenApp) => void;
}

/** A row as an item to open again (its app by name, or its starter). */
const itemFromApp = (a: OpenApp, candidate?: ReturnType<typeof savedCandidate>): Item => ({
  type: a.catalogId ? 'starter' : 'row', name: a.name, id: a.catalogId ?? candidate?.id ?? a.key, description: '', opensIn: a.opensIn, by: 'server', provider: a.catalogId ? null : candidate?.provider ?? null, version: '', attr: '', path: '', sourceId: '', setId: '', app: a.app ?? a.name,
  shares: false, runnable: true, unsure: false, installed: false, also: [], ready: true, tier: 0, ord: 0, group: 0, detail: '',
});

let counter = 0;

/** The places drawn now that list a computer's opened apps, by computer: a new page counts for a launch an earlier one began. The
 *  menu, the Board's tiles and the small launcher do not list them. */
const lists = new Map<string, number>();
function listsNow(cid: string): () => void {
  lists.set(cid, (lists.get(cid) ?? 0) + 1);
  return () => void lists.set(cid, (lists.get(cid) ?? 1) - 1);
}

/** Calls `tell` once if the launch `key` ends as not started, however many tries it takes (a source still getting ready is tried
 *  again by itself, live.ts). Ends unsaid when it opened, was replaced or removed, or the session is another one. */
function whenNotStarted(key: string, same: () => boolean, tell: () => void): void {
  const over = (): boolean => {
    const s = ops.get(), row = s.patches.get(key);
    if (!same() || s.forgotten.has(key) || !s.launches.some((l) => l.key === key)) return true;
    if (!row?.state || row.state === 'starting' || (row.state === 'not_started' && row.code === 'source_warming')) return false;
    if (row.state === 'not_started' && row.code !== 'replaced') tell();
    return true;
  };
  if (over()) return;
  const off = ops.subscribe(() => { if (over()) off(); });
}

export function useApps(o: { target?: Target | null | undefined; nav: AppsNav; /** A place that shows no code (a Board tile): leaving it wipes none. */ keepCodes?: boolean }) {
  const { nav } = o;
  const t = useStrings(strings);
  const opened = useOpenApps();
  const snap = useOps();
  const launchM = useOpenApp();
  const stopM = useStopApp();
  const checkM = useCheckApp();
  const restartM = useRestartApp();
  const forgetM = useForgetApp();

  // Live: Open, Stop, Check and Restart run through core's run-open machine; the list is the recent list's
  // rows of this computer plus this session's launches (parts/live.ts).
  const live = useLiveApps(LIVE, t('src.catalogue'), t('src.other'), o.target, t('src.files'));
  const cid = live.target?.container.id;
  const core = useCore();
  const target = o.target === undefined ? live.target ?? core.target : o.target;
  const listed = useShellData().computers.find((c) => c.id === target?.container.id);
  // Asked for only while the list does not name it.
  const read = useLaunchComputer(listed?.name ? null : target);
  const computer = listed?.name || read.data?.name || t('launch.thisComputer');
  const rows = useMemo(() => merge(opened.data, snap).filter((r) => !LIVE || r.computer === cid), [opened.data, snap, cid]);

  // Options for an item; `reopen`: a row's own app opened again by name (no starter, no search candidate kept).
  // `row`: the opened app they were asked for on.
  const [options, setOptionsState] = useState<{ item: Item; reopen: boolean; row?: string } | null>(null);
  const setOptions = (item: Item | null, reopen = false, row?: string) => setOptionsState(item ? { item, reopen, ...(row !== undefined ? { row } : {}) } : null);
  const [share, setShare] = useState<{ item: Item; o: OpenOpts } | null>(null);
  const [stopping, setStopping] = useState<OpenApp | null>(null);
  const [dismissing, setDismissing] = useState<OpenApp | null>(null);

  // An account, realm or computer switch closes what was open for the old one: Options (its secret values), the
  // share note and the Stop confirm never act in the new context.
  useLayoutEffect(() => {
    setOptionsState(null);
    setShare(null);
    setStopping(null);
    setDismissing(null);
  }, [core.account, core.realm, target?.project.id, target?.container.id]);

  // Access codes live in memory only: leaving the place that shows them forgets them.
  const keepCodes = !!o.keepCodes;
  useEffect(() => (keepCodes ? undefined : () => ops.wipeCodes()), [keepCodes]);

  const listsRows = !keepCodes && !nav.follow;
  useEffect(() => (listsRows && cid ? listsNow(cid) : undefined), [listsRows, cid]);

  // ── Actions ───────────────────────────────────────────────────────────────────────

  /** Where a marked row's plan runs again: this place's machine and Open, while it is mounted and shows the computer
   *  it showed at the press (live.ts Recovery). */
  const shownNow = useRef(cid);
  shownNow.current = cid;
  /** Apps whose running copies are being asked for: a second press meanwhile starts nothing. */
  const asking = useRef(new Set<string>());
  // The same for the eye: the button that was pressed looks busy from the press on, until the app is in the list.
  const [asked, setAsked] = useState<ReadonlySet<string>>(() => new Set());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => void (mounted.current = false);
  }, []);
  const at = (stays?: () => boolean, stopped = false): RecoverAt => ({ live, launch: (item, op) => void launch(item, op, false, stays, false, stopped), shows: () => mounted.current && shownNow.current === cid });

  // The row open now. An answer comes after a wait, and another row may have been opened meanwhile: it closes only its
  // own row, and opens its row only while nothing else was opened since the press (its note stands on the row either way).
  const openNow = useRef(nav.selected);
  openNow.current = nav.selected;
  /** Taken at a press on row `key`: whether what is open is still what was open then, or that row itself. */
  const opener = (key: string): (() => boolean) => {
    const was = openNow.current;
    return () => mounted.current && (openNow.current === was || openNow.current === key);
  };
  const closeOwn = (key: string) => {
    if (mounted.current && openNow.current === key) nav.select(undefined, { replace: true });
  };

  /** Ends a row's note, except one about a start that is still reserved: neither an Undo nor a plain new copy clears that. */
  const dropSaid = (key: string) => {
    const said = ops.get().patches.get(key)?.note;
    if (said !== 'restartKept' && said !== 'openKept') ops.unset(key, 'note');
  };

  /** A row's note, except over one about a start that is still reserved: that names the way out. */
  const say = (key: string, note: 'execOff' | 'restartHeld' | 'stopFailed' | 'restartRefused' | 'openRefused') => {
    dropSaid(key);
    if (!ops.get().patches.get(key)?.note) ops.patch(key, { note });
  };

  const closeAsks = () => {
    setOptions(null);
    setShare(null);
  };

  /** `stays`: a launch that follows a wait (a Restart): the new copy is opened only while it says so, and an Options or a
   *  share note opened meanwhile stays open. `again`: tried again from the row of a Restart that did not start.
   *  `stopped`: a Restart stopped the app for it; Open again stops nothing. */
  async function launch(wanted: Item, given: OpenOpts = {}, reopen = false, stays?: () => boolean, again = false, stopped = false) {
    // A row opened again carries its number in its name ("Firefox 2"): the new copy gets its own.
    const name = marked(wanted) ? wanted.name : baseName(wanted);
    let item: Item = name === wanted.name ? wanted : { ...wanted, name, app: wanted.app || name };
    let op = given;
    const opensIn = op.opensIn ?? (item.opensIn === 'unknown' ? undefined : item.opensIn);
    if (!opensIn) return setOptions(item, reopen);
    // An app that keeps to one copy per data folder: the computer is asked which copies run, also those opened from
    // another browser. Not in a Restart: the copy just stopped may still be ending.
    let taken: number[] = [];
    if (LIVE && !stays && !marked(item) && keepsApart(item) && live.target) {
      if (asking.current.has(item.id)) return;
      asking.current.add(item.id);
      setAsked(new Set(asking.current));
      try {
        taken = await takenOn(live.target, item);
      } finally {
        asking.current.delete(item.id);
        setAsked(new Set(asking.current));
      }
      if (!mounted.current || shownNow.current !== cid) return;
    }
    // Never a second copy over one whose outcome is not read back (read from the store, not this render).
    // Live: the recent list is read again first, so a copy another tab stored holds this Open too.
    if (LIVE) relistStored(live);
    const now = merge(opened.data, ops.get()).filter((r) => !LIVE || r.computer === cid);
    // A reopen by name has no candidate (its row key is not one).
    const candidate = reopen ? undefined : candidateOf(item);
    const held = unresolved(now, { ...(item.type === 'starter' ? { catalogId: item.id } : {}), app: item.app || item.name, ...(candidate ? { candidate } : {}) });
    const first = held[0];
    if (first) {
      ops.patch(first.key, { note: first.state === 'starting' ? 'opening' : 'held' });
      // Options closes too: its values never stay open over the row that holds them back.
      if (!stays) closeAsks();
      if (!stays || stays()) nav.onHeld?.(first.key);
      return;
    }
    const apart = marked(item) ? undefined : apartOf({ ...item, name: wanted.name }, now, taken);
    if (apart) {
      item = { ...item, name: `${item.name} ${apart.n}`, app: item.app || item.name };
      op = { ...op, apart };
    }
    const key = `local-${Date.now()}-${counter++}`;
    ops.addLaunch({
      key, name: item.name, ...(item.type === 'starter' ? { catalogId: item.id } : {}), ...(candidate ? { candidate } : {}), ...(item.agent ? { agent: item.agent } : {}), app: item.app || item.name, opensIn, state: 'starting', terminal: null, handle: '', // no handle until the computer admits the launch
      // A Files launch lists no settings: its only one is internal (the file's path rides as a staged value).
      source: item.type === 'starter' ? t('src.catalogue') : sourceWord(t, item.provider, computer), command: '', settings: marked(item) ? [] : Object.keys(op.env ?? {}), urls: {}, startedAt: Date.now(), ...(cid ? { computer: cid } : {}),
      ...(marked(item) ? { p: item.p } : {}), ...(stays || again ? { restarted: true as const } : {}),
      ...(op.cwd || op.shell || Object.keys(op.env ?? {}).length ? { retryNeedsOptions: true } : {}),
    });
    if (!stays) {
      // Started again with its options: what an earlier press on that row was refused for is over.
      if (options?.row !== undefined) dropSaid(options.row);
      closeAsks();
    }
    if (!stays || stays()) nav.onListed?.(key);
    if (LIVE) {
      const same = sameSession();
      const r = await liveOpen(live, key, item, op, reopen);
      // A new copy that did not start, with neither the place that was pressed nor a list of this computer's apps in sight: it is
      // said, and after a Restart also that the app was stopped for it.
      if (stays) whenNotStarted(key, same, () => {
        if (!(mounted.current && shownNow.current === cid) && !lists.get(cid ?? '')) showToast({ title: t('st.notStarted', { name: item.name }), ...(stopped ? { body: t('st.notStartedNext') } : {}), tone: 'error' });
      });
      return r;
    }
    try {
      const r = await launchM.mutateAsync({ id: item.id, name: item.name, ...(item.type === 'starter' ? { catalogId: item.id } : {}), app: item.app || item.name, opensIn, ...(op.args?.length ? { args: op.args } : {}), ...(op.env ? { envNames: Object.keys(op.env) } : {}) });
      if (r.outcome === 'done') ops.patch(key, { state: r.data?.state ?? 'starting', ...(r.data?.accessCode ? { accessCode: r.data.accessCode } : {}) });
      else if (r.outcome === 'pending') ops.patch(key, { state: 'unknown', code: 'start_unconfirmed' });
      else ops.patch(key, { state: 'not_started', code: r.code ?? 'couldnt_start' });
    } catch (e) {
      // not_wired: the source refused the call before sending anything, so it is "didn't start", never "may have gone through".
      if ((e as { kind?: string }).kind === 'not_wired') ops.patch(key, { state: 'not_started', code: 'couldnt_start' });
      else ops.patch(key, { state: 'unknown', code: 'start_unconfirmed' });
    }
  }

  const needsShare = (item: Item) => item.type === 'starter' && item.shares && !snap.acked.has(item.id) && !(LIVE && liveAcked(item.id));
  /** The first Open of a starter that shares files says so once. */
  function open(item: Item, op: OpenOpts = {}) {
    if (needsShare(item)) return setShare({ item, o: op }); // the Options it was opened with go through the note
    void launch(item, op);
  }

  /** One action per row at a time: a second press while one runs does nothing. A Check may be
   *  waiting out a server's Retry-After (up to minutes): a Stop or Restart goes ahead of it and the Check's read
   *  is dropped (live.ts liveCheck), so a Stop is never refused for a read. */
  const busyNow = (key: string, overCheck = false): boolean => {
    const b = ops.get().patches.get(key)?.busy;
    return b !== undefined && !(overCheck && b === 'check');
  };
  /** The store's session at the press. The store is reset when the session ends or the account or realm changes, and
   *  the next session may list a row under the same key: an answer that comes after the reset writes nothing (no note,
   *  state or selection, and no busy mark settled). */
  const sameSession = (): (() => boolean) => {
    const ep = ops.get().epoch;
    return () => ops.get().epoch === ep;
  };
  /** Settles this action's busy mark only if no other action took the row meanwhile, in the session it began in. */
  const settle = (key: string, mine: 'check' | 'restart' | 'stop', same: () => boolean) => {
    if (same() && ops.get().patches.get(key)?.busy === mine) ops.unset(key, 'busy');
  };

  async function check(r: OpenApp) {
    // Live, a row with no handle names nothing to read: no Check is offered for it (start_unread), and none runs.
    if (busyNow(r.key) || (LIVE && !ops.get().runs.get(r.key))) return;
    const same = sameSession();
    ops.patch(r.key, { busy: 'check' });
    dropSaid(r.key);
    try {
      if (LIVE) return await liveCheck(live, r.key);
      const res = await checkM.mutateAsync({ key: r.key });
      if (res.outcome === 'done' && same()) ops.patch(r.key, { state: res.data?.state ?? r.state, code: '' });
    } catch {
      /* still unknown: the row keeps saying so */
    } finally {
      settle(r.key, 'check', same);
    }
  }

  async function restart(r: OpenApp) {
    if (busyNow(r.key, true)) return;
    const same = sameSession();
    const stays = opener(r.key);
    const here = at(stays, true);
    ops.patch(r.key, { busy: 'restart' });
    dropSaid(r.key);
    // On a row already unknown, "Didn't restart" alone reads as settled: the note says it is still unknown.
    const failedNote = r.state === 'unknown' ? 'restartFailedUnknown' : 'restartFailed';
    try {
      if (LIVE) {
        // Checked before anything is stopped: a Files launch without its plan restarts only from Files;
        // without the exec permission nothing is stopped; a held Files launch is checked first, never restarted.
        const how = recoveryFor(r);
        if (how.kind === 'files') return void nav.openFiles?.(r);
        if (!can('computers.actions.exec')) return void (say(r.key, 'execOff'), nav.select(r.key));
        if (how.kind === 'plan' && heldOpen(r)) return void (say(r.key, 'restartHeld'), nav.select(r.key));
        if (how.kind === 'plan') {
          const ready = await how.rec.prepare(here);
          if (!ready.ok) {
            if (same()) {
              if (ready.kept) ops.patch(r.key, { note: 'restartKept' });
              else say(r.key, 'restartRefused');
              if (stays()) nav.select(r.key);
            }
            return;
          }
          let done: Awaited<ReturnType<typeof liveRestart>> | 'threw' | 'execOff' | 'restartHeld' | 'moved' = 'threw';
          let kept = false;
          try {
            // Checked again after the claim, right before the Stop (nothing awaits in between): the permission or the
            // row, the computer this place shows, or the session, may have changed while prepare waited.
            if (!can('computers.actions.exec')) done = 'execOff';
            else if (!here.shows() || !same()) done = 'moved';
            else if (liveHeld(r.key)) done = 'restartHeld';
            else done = await liveRestart(live, r.key, ready.go);
          } finally {
            // Every exit before the new launch: what prepare claimed is dropped, and the answer is checked.
            // Anything but freed (or nothing claimed) leaves the new start reserved: the row says so.
            if (done !== 'done') {
              const out = await ready.unsent().catch(() => 'unresolved' as const);
              kept = out !== 'freed' && out !== 'none';
            }
          }
          // The original row keeps its own outcome. An unconfirmed stop is said first; then a reservation kept.
          const note =
            done === 'unconfirmed' ? 'restartUnconfirmed'
            : kept ? 'restartKept'
            : done === 'failed' ? failedNote
            : done === 'execOff' || done === 'restartHeld' ? done
            : done === 'moved' ? 'restartRefused'
            : null;
          if (note && same()) {
            ops.patch(r.key, { note });
            if (stays()) nav.select(r.key);
          } else if (same()) ops.unset(r.key, 'note');
          return;
        }
        const from = itemFor(r.key);
        const done = await liveRestart(live, r.key, () => void launch(from?.item ?? itemFromApp(r), from?.o ?? { opensIn: r.opensIn }, from ? from.reopen : !r.catalogId, stays, false, true));
        // A restart that started nothing (live.ts liveRestart): the stop failed, or its outcome is unknown.
        if ((done === 'failed' || done === 'unconfirmed') && same()) {
          ops.patch(r.key, { note: done === 'failed' ? failedNote : 'restartUnconfirmed' });
          if (stays()) nav.select(r.key);
        }
        return;
      }
      const res = await restartM.mutateAsync({ key: r.key });
      if (!same()) return;
      if (res.outcome === 'done') ops.patch(r.key, { state: res.data?.state ?? 'starting', code: '', ...(res.data?.accessCode ? { accessCode: res.data.accessCode } : {}) });
      else if (res.outcome === 'pending') ops.patch(r.key, { state: 'unknown', code: 'start_unconfirmed' });
      else ops.patch(r.key, { note: failedNote });
    } catch {
      if (same()) ops.patch(r.key, { state: 'unknown', code: 'start_unconfirmed' });
    } finally {
      settle(r.key, 'restart', same);
    }
  }

  async function stop(r: OpenApp) {
    if (busyNow(r.key, true)) return void setStopping(null);
    const same = sameSession();
    ops.patch(r.key, { busy: 'stop' });
    dropSaid(r.key);
    try {
      if (LIVE) {
        // A close that was not sent, or that left the app running, leaves the row as it was with the failure note.
        const res = await liveStop(live, r.key);
        if (same() && res && (res.notSent || res.state === 'running')) say(r.key, 'stopFailed');
        return;
      }
      const res = await stopM.mutateAsync({ key: r.key });
      if (!same()) return;
      if (res.outcome === 'done') ops.patch(r.key, { state: 'stopped', code: '' });
      // Only an outcome that may have gone through is unconfirmed; a definite failure or an unsent stop
      // leaves the row as it was, with a note.
      else if (res.outcome === 'failed' || res.outcome === 'not_sent') say(r.key, 'stopFailed');
      else ops.patch(r.key, { state: 'unknown', code: 'stop_unconfirmed' });
    } catch {
      if (same()) ops.patch(r.key, { state: 'unknown', code: 'stop_unconfirmed' });
    } finally {
      settle(r.key, 'stop', same);
      // The Stop confirm of the next session is its own, and so is one opened meanwhile for another app.
      if (same()) setStopping((now) => (now?.key === r.key ? null : now));
    }
  }

  /** Remove of a row whose terminal may still be open: only its DELETE (live.ts liveRemove). Unconfirmed, the row stays
   *  with a note. */
  async function remove(r: OpenApp) {
    if (!LIVE || busyNow(r.key, true)) return;
    const same = sameSession();
    const stays = opener(r.key);
    // Busy as a Stop is (it ends something on the computer): one action of the row at a time.
    ops.patch(r.key, { busy: 'stop' });
    dropSaid(r.key);
    try {
      const out = await liveRemove(live, r.key);
      if (!same()) return;
      if (out === 'removed') closeOwn(r.key);
      else {
        ops.patch(r.key, { note: 'removeUnconfirmed' });
        if (stays()) nav.select(r.key);
      }
    } finally {
      settle(r.key, 'stop', same);
    }
  }

  function forget(r: OpenApp) {
    // A leftover terminal never just leaves the list: its Remove closes it first.
    if (LIVE && ops.get().runs.get(r.key)?.left) return void remove(r);
    const same = sameSession();
    // An Undo brings the row back without what an earlier press was refused for.
    dropSaid(r.key);
    if (LIVE) {
      // A row an Open-with hold keeps: the warned Remove frees the hold, and the row goes only once that answered
      // freed (no Undo: a freed hold cannot come back). Otherwise it stays, with its Check and Remove, and a note.
      if (!liveUndoable(r.key)) {
        const stays = opener(r.key);
        return void liveRemoveHold(r.key).then((out) => {
          if (!same()) return;
          if (out === 'freed') {
            closeOwn(r.key);
            showToast({ title: t('forgot', { name: r.name }), tone: 'info' });
          } else {
            // A start still reserved stays said: it names the way out (dropSaid kept it).
            if (!ops.get().patches.get(r.key)?.note) ops.patch(r.key, { note: 'notForgotten' });
            if (stays()) nav.select(r.key);
          }
        });
      }
      // Live: off this list and the recent list; nothing is sent, so the Undo brings it back as it was.
      const undo = liveForget(r.key, live);
      if (nav.selected === r.key) nav.select(undefined, { replace: true });
      return void showToast({ title: t('forgot', { name: r.name }), tone: 'info', action: { label: t('forgot.undo'), onAction: undo } });
    }
    ops.forget(r.key);
    if (nav.selected === r.key) nav.select(undefined, { replace: true });
    // A Forget that didn't go through brings the row back with a note, so the Undo toast never lies.
    void forgetM.mutateAsync({ key: r.key }).catch(() => {
      if (!same()) return;
      ops.unforget(r.key);
      ops.patch(r.key, { note: 'notForgotten' });
      nav.select(r.key);
    });
    showToast({ title: t('forgot', { name: r.name }), tone: 'info', action: { label: t('forgot.undo'), onAction: () => { if (same()) ops.unforget(r.key); } } });
  }

  /** Forget, or for a row whose Open may still be going through, a Dismiss that warns first: the row is what
   *  holds a second Open of its app, so removing it could start a second copy. */
  function askForget(r: OpenApp) {
    if (heldOpen(r)) return void setDismissing(r);
    forget(r);
  }

  /** Starts a marked row again through its plan (a new claim): nothing is stopped. */
  async function replan(r: OpenApp, rec: Extract<ReturnType<typeof recoveryFor>, { kind: 'plan' }>['rec']) {
    if (!can('computers.actions.exec')) return void (say(r.key, 'execOff'), nav.select(r.key));
    const same = sameSession();
    const stays = opener(r.key);
    const ready = await rec.prepare(at(stays));
    // A reset while it prepared: the press was the last session's, so nothing starts in this one and what it claimed
    // is dropped (unsent cleanup).
    if (!same()) {
      if (ready.ok) void ready.unsent().catch(() => undefined);
      return;
    }
    // Refused (another computer, no machine, a claim refused): nothing was sent, and the row says so; a claim it could
    // not clear holds the next try, and the row says that instead.
    if (!ready.ok) {
      if (ready.kept) ops.patch(r.key, { note: 'openKept' });
      else say(r.key, 'openRefused');
      if (stays()) nav.select(r.key);
      return;
    }
    // It opens now: what an earlier press was refused for is over.
    ops.unset(r.key, 'note');
    ready.go();
  }

  function act(r: OpenApp, a: Action) {
    // A Files launch starts again only through its plan, or (without one) from Files.
    if (a === 'files') return void nav.openFiles?.(r);
    if (LIVE && marked(r) && (a === 'openAgain' || a === 'retry' || a === 'options' || a === 'pick' || a === 'plain')) {
      const how = recoveryFor(r);
      return void (how.kind === 'plan' ? replan(r, how.rec) : nav.openFiles?.(r));
    }
    switch (a) {
      case 'stop':
      case 'stopAgain':
        return setStopping(r);
      case 'check':
        return void check(r);
      case 'remove':
        return void remove(r);
      case 'openAgain':
      case 'retry': {
        if (LIVE && !canRetry(r)) return;
        ops.unset(r.key, 'note');
        if (!LIVE) return open(itemFromApp(r));
        const from = itemFor(r.key);
        if (from && (!from.reopen || r.restarted)) return void launch(from.item, from.o, from.reopen, undefined, r.restarted);
        return void launch(itemFromApp(r, savedCandidate(r)), { opensIn: r.opensIn }, !r.catalogId && !savedCandidate(r));
      }
      case 'switch': {
        if (nav.follow) return nav.follow(r.key);
        const twin = rows.find((x) => x.key !== r.key && x.catalogId === r.catalogId && (x.state === 'running' || x.state === 'ready'));
        return twin ? nav.select(twin.key) : undefined;
      }
      case 'apps':
        if (nav.follow) return nav.follow(r.key);
        return nav.showOpen ? nav.showOpen() : nav.select(undefined, { replace: true });
      case 'starters':
        return nav.showFind?.();
      case 'options':
      case 'pick':
      case 'plain': {
        // The item the row was opened from, when this session has it. A row that is not a starter has no
        // candidate to send again (its key is not one): a pick searches Find for its app, and
        // Options opens its app by name.
        // A pick (more than one match, a version the computer refuses, tools it lacks) never sends the same
        // request again: a starter opens its Options fresh, anything else searches Find.
        const from = a === 'pick' ? undefined : itemFor(r.key);
        if (from) return setOptions(from.item, from.reopen, r.key);
        if (r.catalogId) return setOptions(itemFromApp(r), false, r.key);
        if (a === 'pick') return nav.showFind?.(r.app ?? r.name);
        const candidate = savedCandidate(r);
        if (candidate) return setOptions(itemFromApp(r, candidate), false, r.key);
        return setOptions(itemFromApp(r), true, r.key);
      }
      default:
        return undefined;
    }
  }

  /** The row's note, if any, while it agrees with the state beside it (the state can change by itself, or in another
   *  tab). "held"/"opening" and the notes that ask for a check describe a row still unresolved: once it is known to run, a
   *  restart that did not happen is said without the check. "Didn't stop" and "didn't restart" are over for an app that
   *  has ended: it offers its next start itself. */
  const noteOf = (r: OpenApp) => {
    const raw = snap.patches.get(r.key)?.note;
    const ended = r.state === 'stopped' || r.state === 'exited' || r.state === 'not_started';
    switch (raw) {
      case 'held':
      case 'opening':
        return r.state === 'unknown' || r.state === 'starting' ? raw : undefined;
      case 'restartHeld':
      case 'restartUnconfirmed':
      case 'restartFailedUnknown':
        return heldOpen(r) ? raw : ended ? undefined : 'restartFailed' as const;
      case 'restartFailed':
      case 'restartRefused':
      case 'stopFailed':
        return ended ? undefined : raw;
      default:
        return raw;
    }
  };

  // Cells and panels are memoized by their places, but the actions close over this render's machine, computer
  // and rows: they call the latest handlers through this ref, never the render they were built in. (The live
  // machine is made in an effect, so the first render's actions have none: a stale Open sent nothing.)
  const latest = useRef({ open, act, launch, setOptions });
  latest.current = { open, act, launch, setOptions };

  // What "See open apps" does here: the list of the apps open now, or the row itself where there is no list. Null when no
  // app is open: the button would show an empty list, so it is not drawn.
  const seeOpen: 'list' | 'row' | null = nav.follow ? 'row' : rows.some((r) => openMatches(r, 'running')) ? 'list' : null;

  return {
    t, live, cid, computer, rows, opened, snap, latest, seeOpen,
    launch, open, check, restart, stop, remove, forget, askForget, act, noteOf,
    options, setOptions, needsShare, share, setShare, stopping, setStopping, dismissing, setDismissing,
    stopPending: stopM.isPending,
    /** Whether this app's Open was pressed and it is not in the list yet: its button looks busy. */
    pressed: (item: Pick<Item, 'id'> | undefined) => item !== undefined && asked.has(item.id),
  };
}

export type Apps = ReturnType<typeof useApps>;

/** The share note's confirm: remembered once, then the Open it held goes ahead. */
export function confirmShare(a: Apps): void {
  if (!a.share) return;
  ops.ack(a.share.item.id);
  if (LIVE) liveAck(a.share.item.id);
  void a.launch(a.share.item, a.share.o);
}
