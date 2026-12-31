// Tasks: the tasks (delegate sessions) the Bot opened, what each is doing and what it waits on, and each one open (TaskView).
// A row opens its task: its title is a link to the task's address (a new tab on a middle click), the row and Enter open it
// here. Stop asks first (with "also close it"); one stop at a time, and an unknown outcome shows only "Check again" until the
// state is read back, never a second Stop. While the browser is offline Stop waits and says so (an open confirm too): sent then,
// its answer could only be "may have been stopped".
//
// The open task (`wsel`, the open list's own selection key, so a selected row stays marked while its task is open) is looked
// for in the open tasks, then in the finished ones: a saved address of a finished task opens the finished list and reads older
// pages until the task is found, LOOKUP_PAGES pages were read for it (then the view offers to search older ones) or none are
// left. A task this Bot does not list, once every finished task was read (every page whole and agreeing with the count) by
// reads made since it was asked for, is said to be unavailable, never guessed; a failed or incomplete read is said as a
// failure or still opening, never as absence. A task shown from an out-of-date list, or kept after it left the open list, is
// read only: nothing acts on it (Message, Stop, Allow everything, its conversation's cards).
import {
  Stack, AnatomySection, Band, Checkbox, ConfirmDialog, DataTable, EmptyState, Facts, formatNumber, LinkButton, OutcomeBanner, Skeleton, StatusPill, TextButton, When, createColumnHelper,
  statusPillMetrics, formatRelative, useContainerNarrow, useDataView, useDrawerParam, useGo, useNow, usePathname, useSearch, useSearchParam, useStrings, type Answer, type BotHome, type GateView, type RowActionEntry,
  type Tone,
} from '@kit';
import { fixtureModeActive } from '@core';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { heldAttempt, type BotView, type Change, type Computer, type Delegate, type FinishedList, type LogRow, type StopLeft } from '../data';
import { botMapOf } from '../map/read';
import { MapSwitch } from '../map/MapSwitch';
import { loadMap, type WorkView } from '../map/workView';
import { plainLine, scrubSecrets } from '../logic';
import { stateWordOf, type StateWord } from '../task.logic';
import strings from '../strings.en.json';
import { dialogOutcome } from './Bits';
import { focusSearchNear } from './paneFocus';
import { FACTS_IN_CELL } from './RowFacts';
import { sampleTaskStops } from './sampleTaskStops';
import { taskCell } from './TaskCell';
import { TaskRow } from './TaskRow';
import { TaskView, type TaskLookup } from './TaskView';
import { taskTitle } from './taskWords';
import { useOnline } from './useBotActivity';
import m from '../map/switch.module.css';
import l from './link.module.css';
import s from './pane.module.css';

/** The map of the Bot and its tasks. */
const MapView = lazy(loadMap);

const TONE: Record<StateWord, Tone> = { working: 'ok', waiting: 'accent', question: 'accent', needsYou: 'accent', idle: 'neutral', stopping: 'info', closed: 'neutral' };
const col = createColumnHelper<Delegate>();
/** The web's list leaves the table's columns to its one row (TaskRow). */
const LISTED = FACTS_IN_CELL ? { list: false as const } : {};
/** Up to this many open tasks are seen at a glance: the list needs no search, no headings between its rows and no bar over
 *  them, only the card's head. The terminal keeps its bar at every count. */
const GLANCE_MAX = 8;
/** Below this width a row's actions are all in its ⋯ and the row itself opens the task (the head's fold line). */
const FOLD_BELOW = 600;
/** Older finished pages read by themselves for one task asked for. */
const LOOKUP_PAGES = 8;
/** How long a task that left the open list stays shown while it is looked for among the finished ones. */
const KEEP_MS = 30_000;

/** What opening a task needs: the Bot's name, its computer (where every task's chat lives) and the chat's place, and the AI
 *  page's address of a task's conversation ('' for none). Without it rows do not open. */
export interface TaskViewHost {
  botName: string;
  /** The Bot's identity (a Bot made again under the same address is another one): what the view keeps is scoped to it. */
  botUid?: string;
  botComputerId: string;
  home: BotHome | null;
  aiHref: (sessionId: string) => string;
  /** Opens the Bot's Allow everything setting from a task's approval card; undefined while it is not on offer (not confirmed
   *  off, or a change unconfirmed). */
  allowAll?: (() => void) | undefined;
}

interface Props {
  delegates: readonly Delegate[];
  computers: readonly Computer[];
  stop: Change<StopLeft | void, { sessionId: string; close: boolean }>;
  canStop: boolean;
  onHelpers?: () => void;
  /** The finished tasks: their count always, the tasks themselves only once they are opened (`finished=1`). */
  finished: FinishedList & { open: boolean };
  /** True until the open tasks are first read. */
  loading?: boolean;
  error?: unknown;
  /** The last refresh of the open tasks failed (its error): the rows shown are the last ones read, said above them with the
   *  failure's details. */
  staleError?: unknown;
  /** When the open tasks were last read (ms); with `staleError`, the elapsed times stop there. */
  readAt?: number;
  /** When that read was STARTED (ms; 0: not known): a task missing from it is missing only if it was sent after the task was
   *  asked for. Absent: `readAt`. */
  readFrom?: number;
  /** A read of the open tasks is on its way: no task is said to be missing on the answer before it. */
  fetching?: boolean;
  onRefresh?: () => void;
  /** Opens the message form for a task (its inline row action); without it the rows have no Message. */
  onMessageTask?: (task: Delegate) => void;
  /** Opens a task in place (TaskView); without it the rows do not open. */
  view?: TaskViewHost;
  /** Only the open task's view (and its Stop confirm), over another tab (the Messages tab): no tables. */
  drawerOnly?: boolean;
  /** The task whose Stop was pressed elsewhere (the conversation's line): asked for here, as its own Stop asks, once its list
   *  is read; `onStopAsked` then takes it back. */
  stopAsked?: string | null;
  onStopAsked?: () => void;
  /** A stop of this Bot's went through, and a background program of its task may still run: said until it is closed. Held by the
   *  caller, so it is still said after another tab or another Bot was looked at. */
  left?: StoppedTask | null;
  onLeft?: (task: StoppedTask | null) => void;
  /** What the map of the Bot needs besides its tasks (map/read.ts); absent: there is only the list. */
  map?: { /** undefined: not known yet, nothing of either is shown. */ view: WorkView | undefined; show: (view: WorkView, o?: { once?: boolean }) => void; bot: BotView; rows: readonly LogRow[] | undefined; ownCard: ReactNode; onBot: () => void; onNotUsed: (key: string, view: GateView, answer: Answer) => void } | undefined;
}

/** A stopped task, as its notice names it. `computer`: the name of the computer it ran on, when that is not the Bot's own. */
export interface StoppedTask { sessionId: string; title: string; computer?: string }

export function WorkTab({ delegates: listed, onHelpers, computers, stop, canStop, finished, loading, error, staleError, readAt, readFrom = readAt, fetching = false, onRefresh, onMessageTask, view: host, drawerOnly = false, stopAsked = null, onStopAsked, left = null, onLeft, map }: Props) {
  const t = useStrings(strings);
  const go = useGo();
  const [closeToo, setCloseToo] = useState(false);
  const [stopWindow, showStop, hideStop] = useDrawerParam('win');
  const stopPrefix = 'bot-stop-task:';
  const target = stopWindow?.startsWith(stopPrefix) ? stopWindow.slice(stopPrefix.length) : null;
  const [lastStop, setLastStop] = useState<string | null>(null);
  // A stop the agent took: until a list read after it says what became of the task, the task says it is stopping.
  const [taken, setTaken] = useState<{ sessionId: string; at: number } | null>(null);
  const delegates = useMemo(() => (taken && (readFrom ?? 0) <= taken.at
    ? listed.map((d) => (d.sessionId === taken.sessionId && d.state !== 'closed' ? { ...d, state: 'stopping' as const } : d))
    : listed), [listed, taken, readFrom]);
  const open = useMemo(() => delegates.filter((d) => d.state !== 'closed'), [delegates]);
  // The last refresh of the open tasks failed: the rows are the last ones read (said; their times stop at that read).
  const stale = Boolean(staleError);
  const unknown = stop.outcome === 'pending';
  const online = useOnline();
  const [, setFinishedParam] = useSearchParam('finished');
  // The Bot in view (this tab stays mounted across a Bot switch) and the one the last Stop was asked on: what that stop
  // left behind is said only while its Bot is the one shown.
  const [sel] = useSearchParam('sel');
  const [askedOn, setAskedOn] = useState<typeof sel>(undefined);
  const nameOf = useCallback((id: string) => computers.find((x) => x.id === id)?.name, [computers]);
  // Where a task runs: its computer's name; '' for the Bot's own computer when the agent names none.
  const where = useCallback((d: Delegate) => nameOf(d.computerId || host?.botComputerId || '') ?? '', [nameOf, host?.botComputerId]);
  // The elapsed time of a step moves once a minute while the tab is shown; after a failed refresh it stays at the last read.
  const ticking = useNow(true, 60_000);
  const now = stale && readAt ? readAt : ticking;

  // The open task, and the address a row's title links to: this view with the task open (search text left out).
  const [wsel, openTask, closeTask] = useDrawerParam('wsel');
  const [msg] = useSearchParam('msg');
  const [settings] = useSearchParam('settings');
  const search = useSearch();
  const path = usePathname();
  const hrefOf = useCallback((d: Delegate) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(search)) if (k !== 'wq' && k !== 'wsel' && k !== 'msg') q.set(k, v);
    q.set('tab', 'work');
    q.set('wsel', d.sessionId);
    if (d.state === 'closed') q.set('finished', '1');
    return `${path}?${q.toString()}`;
  }, [search, path]);
  const openOf = useCallback((d: Delegate) => (host ? { href: hrefOf(d), open: () => openTask(d.sessionId) } : undefined), [host, hrefOf, openTask]);

  const started = useMemo(
    () => col.accessor('startedAt', { header: t('work.col.started'), meta: { width: '110px', priority: 3, size: 'fit', fitText: (d: Delegate) => formatRelative(d.startedAt), ...LISTED }, cell: (c) => <When at={c.getValue()} /> }),
    [t],
  );
  const columns = useMemo(
    () => [
      // A list on the web is one row of its own (TaskRow), so the columns are left out of it; the terminal's list keeps them.
      ...(FACTS_IN_CELL ? [col.display({
        id: 'row',
        header: '',
        meta: { table: false, list: 'primary', listWraps: true },
        cell: ({ row: { original: d } }) => {
          const lost = unknown && lastStop === d.sessionId;
          const word = stateWordOf(d);
          const elsewhere = d.computerId && host && d.computerId !== host.botComputerId ? where(d) : '';
          return <TaskRow task={d} t={t} state={lost ? { text: t('work.unknown'), tone: 'warn' } : { text: t(`work.state.${word}`), tone: TONE[word] }} elsewhere={elsewhere} open={openOf(d)} now={now} />;
        },
      })] : []),
      col.accessor('title', {
        header: t('work.col.task'),
        // Measured columns: Where, State and Started take their words' width (their widths stay their floors), the
        // task takes the rest.
        meta: { pinned: true, size: 'fill', ...LISTED },
        cell: (c) => taskCell(c.row.original, t, openOf(c.row.original), now),
      }),
      col.accessor(where, {
        id: 'computer',
        header: t('work.col.where'),
        // Gives way before State (priority 3): on a narrow screen a task's state is what the row is for.
        meta: { width: '160px', priority: 3, size: 'fit', ...LISTED },
      }),
      col.accessor('state', {
        header: t('work.col.state'),
        // A state is never cut ("Needs approval", not "Needs…"): a pill column takes its widest words.
        meta: { width: '170px', size: 'fit', cut: 'never', fitMetrics: statusPillMetrics(true), fitText: (d: Delegate) => (unknown && lastStop === d.sessionId ? t('work.unknown') : t(`work.state.${stateWordOf(d)}`)), ...LISTED },
        cell: (c) => {
          if (unknown && lastStop === c.row.original.sessionId) return <StatusPill tone="warn">{t('work.unknown')}</StatusPill>;
          const word = stateWordOf(c.row.original);
          // A task that waits on the person is a warning, with its mark; the others are live states with a dot.
          return (
            <StatusPill tone={TONE[word]} {...(c.getValue() === 'waiting' ? { icon: 'warn' as const } : { dot: true })}>
              {t(`work.state.${word}`)}
            </StatusPill>
          );
        },
      }),
      started,
    ],
    [t, where, unknown, lastStop, started, openOf, now, host],
  );
  // The Finished table has no row actions but its open, so Started is its last cell, which ends 16 px in, not 12: the kit pads
  // it (DataTable Edges). The open table's Started is followed by its actions cell.

  // The open tasks: searchable (task, what it waits on, computer), newest first, a page at a time; the keys carry a `w` prefix.
  // While a task waits on the person, those come first under their own heading (newest first there too), so the Tasks tab
  // opened from "1 task needs approval" (BackgroundWork) shows them at once, never behind a page of newer tasks.
  const anyWaits = open.some((d) => d.state === 'waiting');
  const group = useMemo(() => ({
    key: (d: Delegate) => (d.state === 'waiting' ? 'waits' : d.state === 'working' || d.state === 'stopping' ? 'works' : 'rest'),
    order: ['waits', 'works', 'rest'] as const,
    label: (k: string) => t(k === 'waits' ? 'work.group.waits' : k === 'works' ? 'work.state.working' : 'work.group.rest'),
  }), [t]);
  const view = useDataView<Delegate>({
    rows: loading ? undefined : open,
    columns,
    getRowId: (d) => d.sessionId,
    search: (d) => [plainLine(scrubSecrets(d.title), 80), d.waitingOn ? plainLine(scrubSecrets(d.waitingOn), 140) : '', where(d)],
    sort: '-startedAt',
    pageSize: 20,
    more: true,
    param: 'w',
    isLoading: loading,
    // Many are read by their headings also when none waits: what works stands before what rests.
    ...(anyWaits || open.length > GLANCE_MAX ? { group } : {}),
    // No rows after a failed refresh is no proof that nothing runs: the table says the read failed (Try again), not "none".
    error: error ?? (stale && open.length === 0 ? staleError : undefined),
  });
  // A search kept from before can hide a task that waits on the person ("1 task needs approval" leads to this tab): said
  // above the list (beside any other notice), with Show all tasks, so the request is never out of sight here.
  // The bar (search, count, reload) comes with the ninth task or a search kept in the address, and then stays for this Bot, so
  // it never goes from under the hand of someone who is typing in it.
  const [barFor, setBarFor] = useState<string | null>(null);
  const botInView = sel ?? '';
  if ((!FACTS_IN_CELL || open.length > GLANCE_MAX || view.isFiltered) && barFor !== botInView) setBarFor(botInView);
  const bar = barFor === botInView;
  // Rows or a table is decided once for a Bot, by its first read: a ninth task brings the bar, but never another shape, which
  // would close an open ⋯ and take the keyboard off its row.
  const [shape, setShape] = useState<{ bot: string; rows: boolean } | null>(null);
  if (!loading && shape?.bot !== botInView) setShape({ bot: botInView, rows: !bar && open.length <= GLANCE_MAX && !view.isFiltered });
  const asRows = FACTS_IN_CELL && (shape?.bot === botInView ? shape.rows : !bar);
  const { groups: _groups, groupOf: _groupOf, ...plainView } = view;
  const waitsHidden = anyWaits && view.isFiltered ? open.filter((d) => d.state === 'waiting' && !view.matchedRows.includes(d)).length : 0;
  // Show all tasks goes with its note: the keyboard goes to the search it cleared (the tasks that wait are listed first under it).
  // (paneFocus: the terminal's own focus system keeps the keyboard there.)
  const showAll = () => {
    view.clearAll();
    focusSearchNear('bot-work');
  };

  // Each Stop asks afresh for its own task: no tick and no refusal carried over from an earlier ask (a pending one is
  // never cleared: reset leaves it as it is).
  const ask = (sessionId: string) => {
    setAskedOn(sel);
    stop.reset();
    setCloseToo(false);
    showStop(stopPrefix + sessionId);
  };
  const cancel = () => {
    hideStop();
    setCloseToo(false);
    stop.reset();
  };
  // Asked for on the conversation's line. Never beside a stop whose outcome is not known, nor for a task that is no longer open.
  const askNow = useRef(ask);
  useEffect(() => { askNow.current = ask; });
  const stopReady = stopAsked !== null && !loading;
  const stopThere = open.some((d) => d.sessionId === stopAsked && d.state !== 'stopping') && !stale && !unknown && canStop;
  useEffect(() => {
    if (!stopReady || stopAsked === null) return;
    if (stopThere) askNow.current(stopAsked);
    onStopAsked?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each task asked for
  }, [stopReady, stopAsked]);
  // The dialog is bound to its task: once that task is not in this Bot's open list (another Bot shown, the task gone), or that
  // list's last refresh failed (the task may have ended since), it is not drawn; a stop already on its way stays to its answer.
  const task = open.find((d) => d.sessionId === target);
  const [openedTask, setOpenedTask] = useState({ target, sel });
  if (target !== openedTask.target) {
    setOpenedTask({ target, sel });
    setCloseToo(false);
  }
  const asking = openedTask.sel === sel && task !== undefined && (stop.running || (!stale && canStop && !unknown && task.state !== 'stopping'));
  // Its task left the list and no stop of it is out: the ask is forgotten, so the task coming back (a switch back to
  // this Bot) never brings the dialog back unasked.
  useEffect(() => {
    if (target !== null && !loading && !asking && !stop.running && !unknown) {
      hideStop();
      setCloseToo(false);
    }
  }, [target, asking, stop.running, loading, unknown, hideStop]);
  // A refusal that came back after its dialog went (the task left the list while the stop was out) is said on the page.
  const leftRefusal = !asking && askedOn === sel && (stop.outcome === 'failed' || stop.outcome === 'not_sent') ? stop.outcome : null;
  const confirmStop = () => {
    // Checked again at the press: the task still in a list read fresh, and the browser online.
    if (!target || !task || stale || !online) return;
    setLastStop(target);
    // A refused or failed stop keeps the dialog open with its reason; a pending one hands over to the page banner.
    void stop.run({ sessionId: target, close: closeToo }).then((r) => {
      if (r.outcome !== 'done' && r.outcome !== 'pending') return;
      if (r.outcome === 'done') {
        setTaken({ sessionId: target, at: Date.now() });
        if (__HUB_FIXTURES__ && fixtureModeActive()) {
          sampleTaskStops.set(target, { closed: closeToo });
          setTimeout(() => onRefresh?.(), 1500);
        }
      }
      hideStop();
      setCloseToo(false);
      if (!r.data?.programMayRun) return;
      const elsewhere = host && task.computerId && task.computerId !== host.botComputerId ? nameOf(task.computerId) : undefined;
      onLeft?.({ sessionId: target, title: task.title, ...(elsewhere ? { computer: elsewhere } : {}) });
    });
  };
  // A row of a list whose last refresh failed acts on nothing (its task may have ended): no Message, and Stop says why it is off.
  // Offline comes before out of date, which it causes.
  const stopOff = (d: Delegate) => unknown || !canStop || d.state === 'stopping' || !online || stale;
  const stopWhy = (d: Delegate) => (d.state === 'stopping' ? t('work.state.stopping') : unknown ? t(lastStop === d.sessionId ? 'work.unknown' : 'work.checkFirst') : !online ? t('line.offline') : stale ? t('bg.stale') : undefined);
  const messageTask = stale ? undefined : onMessageTask;

  // The row's own open (a click on the row, Enter, the touch chevron); Message inline (on a phone in the menu, where no button
  // stands alone on a line and the row's title is the open); Open in AI and Stop in the row menu.
  const narrow = useContainerNarrow(FOLD_BELOW) && FACTS_IN_CELL;
  const entries = (d: Delegate): RowActionEntry[] => {
    const title = taskTitle(d, t);
    const ai = host?.aiHref(d.sessionId) ?? '';
    return [
      ...(host && !narrow ? [{ id: 'open', label: t('work.openOne', { title }), rowOpen: true as const, onAction: () => openTask(d.sessionId) }] : []),
      ...(messageTask ? [narrow
        ? { id: 'message', label: t('task.message'), icon: 'message' as const, opens: true, onAction: () => messageTask(d) }
        : { id: 'message', label: t('task.messageOne', { title }), short: t('task.message'), inline: true, opens: true, onAction: () => messageTask(d) }] : []),
      ...(ai ? [{ id: 'ai', label: t('task.view.openAI'), icon: 'arrow-right' as const, onAction: () => go(ai) }, '-' as const] : messageTask ? ['-' as const] : []),
      { id: 'stop', label: t('work.stopMenu'), icon: 'stop', tone: 'danger', isDisabled: stopOff(d), ...(stopWhy(d) ? { disabledReason: stopWhy(d) } : {}), onAction: () => ask(d.sessionId) },
    ];
  };
  // A finished task opens the same way and has nothing else (its menu would hold only Open in AI, which its view leads with).
  const finishedEntries = host ? (d: Delegate): RowActionEntry[] => [{ id: 'open', label: t('work.openOne', { title: taskTitle(d, t) }), rowOpen: true, onAction: () => openTask(d.sessionId) }] : undefined;

  // ── the open task ──
  // Whose task: the Bot in view, by its address and its identity (a Bot made again under the same address is another Bot).
  const owner = `${sel ?? ''}|${host?.botUid ?? ''}`;
  const finishedErr = finished.open && finished.error;
  // Where the task asked for is: the Bot's list (open, or closed rows it still holds) and the finished tasks read so far. After a
  // failed refresh the list is the last one read: a finished row wins over it, and a task shown from it says so and offers
  // nothing that acts (openTask0, the only task Message, Stop and Allow everything act on, is one the last read proved open).
  const fromList = wsel ? (open.find((d) => d.sessionId === wsel) ?? delegates.find((d) => d.sessionId === wsel)) : undefined;
  const fromFinished = wsel ? finished.rows.find((d) => d.sessionId === wsel) : undefined;
  // A finished task found for the address stays shown while the finished pages move under it (a new finish shifts them): it
  // goes only once every finished task was read, after it was asked for, without it, or with another task, Bot or close. Kept
  // in one update, so a new match is never cleared by the old one's going.
  const [matched, setMatched] = useState<{ owner: string; task: Delegate } | null>(null);
  const matchedTask = matched && matched.owner === owner && matched.task.sessionId === wsel ? matched.task : undefined;
  // Out of date, a task found finished (now, or before the pages moved) wins over the list's last row of it.
  // A finished row wins over the open list's too (that list may be the older of the two reads): a task never opens again.
  const shownTask = fromFinished ?? (stale ? matchedTask : undefined) ?? fromList;
  const staleShown = stale && shownTask !== undefined && shownTask === fromList;
  const openTask0 = !stale && !loading && !error && !fromFinished && fromList && fromList.state !== 'closed' ? fromList : undefined;
  // The finished list's refresh changes with every read: held in a ref, so it is asked for once where it is meant to be.
  const refreshFinished = useRef(finished.refresh);
  const refreshOpen = useRef(onRefresh);
  useEffect(() => {
    refreshFinished.current = finished.refresh;
    refreshOpen.current = onRefresh;
  });
  // Not in the open list once that was read (and its last refresh did not fail): the finished list opens and reads older pages
  // until the task is there or none are left.
  const lookFinished = host !== undefined && wsel !== undefined && !loading && !error && !stale && shownTask === undefined;
  useEffect(() => {
    if (lookFinished && !finished.open) setFinishedParam('1', { replace: true });
  }, [lookFinished, finished.open, setFinishedParam]);
  // At most LOOKUP_PAGES older pages are read by themselves for one task asked for on this Bot (an old or wrong address on a Bot
  // with many finished tasks does not read them all); then the view says the task is not among those read and offers to search
  // further (another LOOKUP_PAGES). Another task, another Bot or closing the view starts again. `at`: when this task was asked
  // for here (its view opened, the Bot or task changed): absence is read only from reads made since.
  const [paged, setPaged] = useState<{ owner: string; sid: string | undefined; n: number; at: number }>({ owner: '', sid: undefined, n: 0, at: Infinity });
  const pagedHere = paged.sid === wsel && paged.owner === owner ? paged.n : 0;
  const askedAt = paged.sid === wsel && paged.owner === owner ? paged.at : Infinity;
  // The one re-read spent on reads that did not add up for this task (below); asked afresh with the task.
  const [checked, setChecked] = useState<{ owner: string; sid: string | undefined; at: number } | null>(null);
  useEffect(() => {
    setPaged({ owner, sid: wsel, n: 0, at: Date.now() });
    setChecked(null);
  }, [wsel, owner]);
  useEffect(() => {
    if (!lookFinished || !finished.open || finished.loading || finished.error || !finished.canMore || pagedHere >= LOOKUP_PAGES) return;
    setPaged((p) => ({ ...p, n: pagedHere + 1 }));
    finished.more();
  }, [lookFinished, finished, pagedHere, wsel, owner]);
  const searchOlder = useCallback(() => setPaged((p) => ({ ...p, n: 0 })), []);
  const budgetOut = finished.canMore && pagedHere >= LOOKUP_PAGES;
  const stillLooking = loading || !finished.open || finished.loading || (finished.canMore && !budgetOut) || (finished.count === undefined && !finished.error);
  // Every finished task read, as the count says (finishedPageOf, useFinishedDelegates): only then is a task not there not this Bot's.
  const { complete, readAt: finishedAt, settled: finishedSettled } = finished;
  // ...and only from reads made since the task was asked for: an open list or a finished read cached from before may miss a task
  // that started or finished since. A read counts from when it was SENT (readFrom, and the finished list's own readAt): one already
  // out at the ask may answer without the task, and one sent in the ask's own millisecond may have been before it. In this order,
  // since the task may finish between two reads: first an open list without it, then the finished tasks read after that. Until both
  // answer the view is still opening.
  const askKey = `${owner}|${wsel ?? ''}|${askedAt}`;
  // When the first open list without the task, its read sent since the ask, was answered: fixed for the ask, so later polls of the
  // open list never put the finished read behind again. It starts again once the task was found (it may leave the list later).
  const [lacking, setLacking] = useState<{ key: string; at: number } | null>(null);
  const openAt = lacking?.key === askKey ? lacking.at : undefined;
  const found = shownTask !== undefined;
  useEffect(() => {
    if (found) setLacking(null);
    else if (lookFinished && readAt !== undefined && readFrom !== undefined && readFrom > askedAt) setLacking((l) => (l?.key === askKey ? l : { key: askKey, at: readAt }));
  }, [found, lookFinished, readAt, readFrom, askedAt, askKey]);
  const current = openAt !== undefined && finishedAt >= openAt;
  // Each is asked for once: a read that then fails is said (Try again reads it), never asked for again by itself. The open list
  // once more when its own re-read was sent in the ask's millisecond; after that its poll goes on (a clock set back makes every
  // answer look older than the ask: never one read after another until it catches up).
  const rereadOpen = useRef('');
  const openBehind = lookFinished && openAt === undefined && askedAt !== Infinity && (readFrom ?? 0) <= askedAt && !fetching;
  useEffect(() => {
    const once = readFrom === askedAt ? `${askKey}|same` : askKey;
    if (!openBehind || rereadOpen.current === once) return;
    rereadOpen.current = once;
    refreshOpen.current?.();
  }, [openBehind, askKey, askedAt, readFrom]);
  const rereadFinished = useRef('');
  const finishedBehind = lookFinished && complete && finishedSettled && openAt !== undefined && finishedAt < openAt;
  useEffect(() => {
    const once = `${askKey}|${openAt ?? ''}`;
    if (!finishedBehind || rereadFinished.current === once) return;
    rereadFinished.current = once;
    refreshFinished.current?.();
  }, [finishedBehind, askKey, openAt]);

  // A task that leaves the open list while its view is shown (it finished, or was stopped and closed) stays shown, said so
  // ("no longer open, checking"), while it is looked for among the finished ones (read again at once), until KEEP_MS after it
  // left: its conversation is not dropped and reopened, and it is never called gone meanwhile. Kept once, on that one
  // transition (proved open by a read, then a read without it), for the same Bot and address; it ends for good when the task
  // is found (anywhere), on a failed read (the failure is said), on another task or Bot, on close, or at its deadline. A kept
  // task offers nothing that acts (no Message, Stop or Allow everything). The transition is taken while rendering (state from
  // the previous render, React's "adjusting state when a prop changes"), so no render in between shows the task gone: the
  // view's conversation stays mounted.
  const [lastOpen, setLastOpen] = useState<{ owner: string; task: Delegate } | null>(null);
  const [kept, setKept] = useState<{ owner: string; task: Delegate; until: number } | null>(null);
  if (openTask0 && (lastOpen?.task !== openTask0 || lastOpen.owner !== owner)) setLastOpen({ owner, task: openTask0 });
  if (!openTask0 && lastOpen) {
    setLastOpen(null);
    if (lastOpen.owner === owner && lastOpen.task.sessionId === wsel && !loading && !error && !stale && shownTask === undefined) {
      setKept({ owner, task: lastOpen.task, until: Date.now() + KEEP_MS });
    }
  }
  useEffect(() => {
    if (!kept) return undefined;
    if (kept.owner !== owner || kept.task.sessionId !== wsel || shownTask !== undefined || error || stale || finishedErr) {
      setKept(null);
      return undefined;
    }
    const id = setTimeout(() => setKept(null), Math.max(0, kept.until - Date.now()));
    return () => clearTimeout(id);
  }, [kept, owner, wsel, shownTask, error, stale, finishedErr]);
  const keptTask = kept && kept.owner === owner && kept.task.sessionId === wsel && shownTask === undefined && !error && !stale && !finishedErr ? kept.task : undefined;
  useEffect(() => {
    if (kept) refreshFinished.current?.();
  }, [kept]);
  // The finished match (declared above): recorded when found, cleared on another task or Bot, or once a complete read made since
  // the ask has it nowhere; one update, so a new match is never cleared by the old one's going.
  useEffect(() => {
    setMatched((m) => {
      if (fromFinished) return m && m.owner === owner && m.task === fromFinished ? m : { owner, task: fromFinished };
      if (m && (m.owner !== owner || m.task.sessionId !== wsel || (complete && current && !fetching && !finished.loading))) return null;
      return m;
    });
  }, [fromFinished, owner, wsel, complete, current, fetching, finished.loading]);
  const viewTask = shownTask ?? keptTask ?? matchedTask;

  // Not found, nothing left to read, and the reads do not add up (the count moved past the pages, a page another than asked, a read
  // on its way): the count and pages are read again once for this task, once they are settled; if they still do not add up, that is
  // said as a failure (Try again reads them again), never as "unavailable".
  const unsure = lookFinished && !viewTask && !finishedErr && !stillLooking && !budgetOut && !complete && finishedSettled;
  const checkedHere = checked && checked.owner === owner && checked.sid === wsel ? checked : null;
  useEffect(() => {
    if (!unsure || checkedHere) return;
    setChecked({ owner, sid: wsel, at: finishedAt });
    refreshFinished.current?.();
  }, [unsure, checkedHere, owner, wsel, finishedAt]);
  // Reads that add up again end that allowance: a later mismatch for the same task is read again once more.
  useEffect(() => {
    if (complete) setChecked(null);
  }, [complete]);
  // Proved missing by reads that had all answered: it stays said while the polls read again, until the task is found or a read fails.
  const proven = lookFinished && complete && current && !fetching;
  const [absent, setAbsent] = useState<string | null>(null);
  useEffect(() => {
    if (proven) setAbsent(askKey);
    else if (viewTask || finishedErr || error || stale) setAbsent(null);
  }, [proven, askKey, viewTask, finishedErr, error, stale]);
  const absentHere = absent === askKey && !viewTask;
  const unproven = checkedHere !== null && finishedAt > checkedHere.at && finishedSettled;
  // A failed read says so (with Try again) before anything else: a refresh of the open tasks that failed leaves a list that
  // proves no absence (it comes first, so its Try again is the one offered), and the finished reads stop on an error.
  const lookup: TaskLookup = viewTask ? 'found'
    : error && !loading ? 'failed'
    : stale ? 'failed'
    : finishedErr && !finished.loading ? 'failed'
    : stillLooking ? 'opening'
    : budgetOut ? 'older'
    : complete ? (proven || absentHere ? 'missing' : 'opening')
    : unproven ? 'failed'
    : absentHere && !finishedSettled ? 'missing'
    : 'opening';
  // What failed, for the error's details and what Try again reads again.
  const failure = lookup !== 'failed' ? null : error && !loading ? 'open' : stale ? 'stale' : finishedErr ? 'finished' : 'unproven';
  const lookupError = failure === 'open' ? error : failure === 'stale' ? staleError : undefined;
  const runsOn = viewTask ? (where(viewTask) || t('work.otherComputer')) : '';
  const chatOn = viewTask && host && viewTask.computerId && viewTask.computerId !== host.botComputerId ? (nameOf(host.botComputerId) ?? null) : null;

  // What the last Stop left: its answer lost (Check again), or a refusal that came back after its dialog went. On the Tasks tab,
  // and in the open task too (taskStopNote): that drawer covers the tab, or stands over the Messages tab, where there is no other
  // place for it.
  const stopNote = unknown ? (
    <OutcomeBanner kind="pending" title={t('work.unknown')} body={t('work.unknownBody')} attempt={heldAttempt(stop)} onCheck={() => stop.readBack()} onDismiss={() => stop.dismiss()} />
  ) : leftRefusal ? (
    <OutcomeBanner kind={leftRefusal} error={{ outcome: leftRefusal, code: stop.code }} attempt={leftRefusal} onDismiss={() => stop.reset()} />
  ) : null;
  // A program of a stopped task may still run: its chat on the AI page lists the task's background programs, each with its Stop.
  // Over the open task the way there is the view's own Open in AI, in its head.
  const leftAi = left ? host?.aiHref(left.sessionId) ?? '' : '';
  const leftName = left ? plainLine(scrubSecrets(left.title), 80) : '';
  const leftInTask = left !== null && left.sessionId === wsel;
  const leftNote = left ? (
    <Band
      size="table"
      tone="warn" /* noDetails: the stop went through; the sentence is the whole fact */
      actions={leftAi && !leftInTask ? <LinkButton size="sm" href={leftAi} iconEnd="arrow-right">{t('work.programLeftSee')}</LinkButton> : undefined}
      onDismiss={() => onLeft?.(null)}
    >
      {left.computer ? t('work.programLeftOn', { name: leftName, computer: left.computer }) : t('work.programLeft', { name: leftName })}
    </Band>
  ) : null;
  // One Stop at a time per Bot, so the task shown may not be the one it was asked for: only that task says it may have been stopped
  // (or that its stop was refused). Any other, or one a reload no longer tells apart, says to check that stop first, as its own
  // Stop does (stopWhy).
  const taskStopNote = lastStop !== null && lastStop === wsel ? stopNote : unknown ? (
    <OutcomeBanner /* noDetails: no error to show, the stop's answer never came */ kind="pending" title={t('work.checkFirst')} body={null} attempt={heldAttempt(stop)} onCheck={() => stop.readBack()} onDismiss={() => stop.dismiss()} />
  ) : null;

  const taskView = host && (
    <TaskView
      sessionId={wsel}
      stopNote={taskStopNote ?? (leftInTask ? leftNote : null)}
      // Replaced for a while by the task's Message form or the Bot's Settings: one drawer at a time (Stop's confirm stands
      // over it, as every confirm does).
      shown={msg === undefined && settings === undefined}
      task={viewTask}
      lookup={lookup}
      {...(lookupError ? { error: lookupError } : {})}
      leaving={keptTask !== undefined && viewTask === keptTask}
      stale={staleShown}
      onSearchOlder={searchOlder}
      botName={host.botName}
      runsOn={runsOn}
      chatOn={chatOn}
      home={host.home}
      aiHref={viewTask ? host.aiHref(viewTask.sessionId) : ''}
      onClose={closeTask}
      onRetry={() => {
        if (failure === 'open' || failure === 'stale') onRefresh?.();
        else if (failure === 'finished') finished.retry();
        else refreshFinished.current?.();
      }}
      // What acts on a task (Message, Stop, the Bot's Allow everything) is offered on a task the last read proved open only:
      // never on a kept, finished or out-of-date one.
      onMessage={openTask0 && viewTask === openTask0 && onMessageTask ? () => onMessageTask(openTask0) : undefined}
      stop={openTask0 && viewTask === openTask0 ? { onPress: () => ask(openTask0.sessionId), isDisabled: stopOff(openTask0), disabledReason: stopWhy(openTask0) } : undefined}
      now={now}
      readAt={viewTask && viewTask === fromList ? readAt : finishedAt || undefined}
      allowAll={openTask0 && viewTask === openTask0 ? host.allowAll : undefined}
    />
  );
  const stopDialog = (
    <ConfirmDialog sign="list"
      overlayId="bots-work-stop"
      isOpen={asking}
      onOpenChange={(o) => !o && cancel()}
      title={t('work.stopTitle')}
      body={t('work.stopBody')}
      confirmLabel={t('work.stopGo')}
      confirmDisabled={!online}
      confirmDisabledReason={t('line.offline')}
      tone="danger"
      busy={stop.running}
      outcome={dialogOutcome(stop)}
      onCheck={() => stop.readBack()}
      onConfirm={confirmStop}
    >
      {task && <Facts layout="spec" columns={1} items={[{ label: t('work.target'), value: plainLine(scrubSecrets(task.title), 80) }]} />}
      <Checkbox label={t('work.alsoClose')} isSelected={closeToo} onChange={setCloseToo} />
    </ConfirmDialog>
  );
  // Over another tab (the Messages tab), the task view alone.
  if (drawerOnly) return <>{taskView}{stopDialog}</>;
  const helpers = onHelpers && { id: 'work-helpers', label: t('workers.title'), icon: 'bot' as const, opens: 'dialog' as const, onPress: onHelpers };
  const refresh = !bar && onRefresh && { id: 'work-refresh', label: t('action.refresh'), icon: 'reload' as const, compact: 'always' as const, onPress: onRefresh };

  const views = map && <MapSwitch view={map.view ?? 'map'} onView={map.show} />;
  if (map && host && map.view !== 'list' && !(error && open.length === 0)) {
    return (
      <div className={m.whole}>
        {views}
        {stopNote}
        {leftNote}
        {staleError ? <Band size="table" tone="warn" error={staleError}>{t('bg.stale')}</Band> : null}
        {loading || !map.view ? <div className={m.waits}><Skeleton rows={3} /></div> : <Suspense fallback={<div className={m.waits} />}>
          <MapView
            map={botMapOf({ bot: map.bot, rows: map.rows, tasks: open, home: host.botComputerId, placeOf: (id) => computers.find((x) => x.id === id), t, now })}
            rows={map.rows} onBot={map.onBot} onTask={openTask} hrefOf={(x) => hrefOf(x.task)} ownCard={map.ownCard} home={host.home}
            readOnly={!online || stale} allowAll={host.allowAll} onRefresh={() => onRefresh?.()} onNotUsed={map.onNotUsed}
            onMessage={messageTask ? (id) => { const d = open.find((x) => x.sessionId === id); if (d) messageTask(d); } : undefined}
            finished={{ count: finished.count, // The finished ones are a list: shown once, the choice stays.
              onShow: () => { map.show('list', { once: true }); setFinishedParam('1', { replace: true }); } }}
          />
        </Suspense>}
        {taskView}
        {stopDialog}
      </div>
    );
  }

  return (
    <Stack gap={4}>
      {views}
      <div className={s.openTasks}><AnatomySection
        id="bot-work"
        title={!loading && !error && open.length > 0 ? `${t('work.title')} · ${formatNumber(open.length)}` : t('work.title')}
        actions={helpers ? { secondary: refresh ? [helpers, refresh] : [helpers] } : refresh ? { secondary: [refresh] } : undefined}
        // The table's own loading and error stand in it, under the head that stays.
        state={{ kind: 'ready' }}
        flush
        // The rows (their elapsed times too), or no rows, after a failed refresh are the last ones read: said, beside a Stop's
        // outcome when there is one, never shown as current.
        notices={
          stopNote || leftNote || staleError || waitsHidden > 0 ? (
            <>
              {stopNote}
              {leftNote}
              {staleError ? <Band size="table" tone="warn" error={staleError}>{t('bg.stale')}</Band> : null}
              {waitsHidden > 0 && (
                <Band tone="warn" size="table" actions={<TextButton onPress={showAll}>{t('work.clearSearch')}</TextButton>} /* noDetails: the page's own search hides a task; no request was refused */>
                  {t('work.waitsHidden', { count: waitsHidden })}
                </Band>
              )}
            </>
          ) : undefined
        }
      >
        <div className={bar ? undefined : l.rows}>
          <DataTable
            bare={!bar}
            fill={false}
            label={t('work.title')}
            // A few tasks are rows, as in the Bot's other tabs; more than a glance holds are a table where it fits (columns to sort).
            {...(asRows ? { presentation: 'list' as const } : {})}
            view={bar ? view : plainView}
            columns={columns}
            search={bar ? t('work.search') : undefined}
            noViewMenu
            onRefresh={onRefresh}
            onRetry={onRefresh}
            countLabel={(n) => t('work.count', { count: n })}
            noMatch={t('work.noMatch')}
            empty={<EmptyState size="sm" icon="programs" title={t('work.empty')} body={t('work.emptyBody')} />}
            {...(narrow && host ? { onRowAction: (d: Delegate) => openTask(d.sessionId) } : {})}
            actions={entries}
          />
        </div>
      </AnatomySection></div>
      {/* The button shows unless the agent's count says there is nothing finished (and the list is closed); the count is the agent's, not the open list's. */}
      {(finished.count !== 0 || finished.open) && (
        <div className={s.finishedBar}>
          <TextButton icon={finished.open ? 'chevron-down' : 'chevron-right'} onPress={() => setFinishedParam(finished.open ? undefined : '1', { replace: true })}>
            {finished.open ? t('work.hideFinished') : finished.count === undefined ? t('work.showFinishedAny') : t('work.showFinished', { count: finished.count })}
          </TextButton>
        </div>
      )}
      {finished.open && finished.loading && finished.rows.length === 0 && <Skeleton rows={3} />}
      {finished.open && finished.rows.length > 0 && (
        <AnatomySection id="bot-work-finished" title={t('work.finishedTitle')} state={{ kind: 'ready' }} flush>
          <div className={l.rows}>
            <DataTable bare fill={false} {...(FACTS_IN_CELL ? { presentation: 'list' as const } : {})} label={t('work.finishedTitle')} data={finished.rows} columns={columns} getRowId={(d) => d.sessionId} noViewMenu {...(finishedEntries ? { actions: finishedEntries } : {})} />
          </div>
        </AnatomySection>
      )}
      {finished.open && !finished.loading && !finished.error && finished.count === 0 && <p className={s.help}>{t('work.finishedNone')}</p>}
      {finished.open && finished.error && (
        <p className={s.help}>
          {t('work.finishedError')} <TextButton onPress={finished.retry}>{t('action.tryAgain')}</TextButton>
        </p>
      )}
      {finished.open && finished.canMore && (
        <div className={s.finishedBar}>
          <TextButton onPress={finished.more}>{t('work.more')}</TextButton>
        </div>
      )}
      {taskView}
      {stopDialog}
    </Stack>
  );
}
