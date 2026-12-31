// The Logs page's controller: one object per computer shown, no React. It owns the query (the
// scheduler, the history window, Live, the side sources, the program output, Export) and publishes
// immutable snapshots the view reads with useSyncExternalStore. Its rules:
//   - Every answer checks a ticket first: a dead controller (dispose) or a newer query drops it unseen.
//   - Rows reach a snapshot only through rules.norm (scrubbed whole, then cut).
//   - A new query aborts the old one: its rows, groups, marks and Live go.
//   - Reads go through LogsApi only (declared routes); the Hub never asks the person to loosen a
//     computer's access rules.
//   - an export or an Explain request that was sent is never resent; Live never reconnects blindly.
import { programModel, type ComputerStanding } from '@core';
import { formatNumber } from '@kit/pure';
import type { LogsApi } from './api';
import * as X from './export';
import * as L from './live';
import * as R from './rules';
import { HubLogsScrub as S } from './scrub';
import {
  DEFAULT_VIEW, isData, isKit, normalizeView, sameView, entryFor, errOf, servedOnlyOf, servedRoute,
  type DataItem, type ErrState, type ItemKind, type ListItem, type StatsView, type Tx, type ViewState,
} from './logic';

const PAGE = 200;
const MAX_SIDE = 2000;
const SNAP_LINES = 2000;
const FRESH_MS = 1200;
const HELD_MAX = 500;
const SAVED_MAX = 10;
/** How long a list read that was told to slow down may just say "still reading" before the page names the next try. */
export const WAIT_SAY_MS = 10_000;

export interface Computer {
  id: string;
  projectId: string;
  name: string;
  running: boolean;
  /** How it stands (core computerStanding), for the words of one that is not running. */
  lifecycle?: ComputerStanding;
  /** The computer's colour as the shell reads it (ComputerMark normalises it; anything else draws no mark). */
  color?: string;
}

/** The record kept for this account and computer (hub_logs_v1): enumerated fields only. */
export interface Prefs {
  saved?: R.Storable[];
  /** The problem strip is collapsed. */
  strip?: 'closed';
}
/** `write` answers whether the browser kept it (a refused write is false). */
export interface PrefStore { read(): Prefs; write(p: Prefs): boolean }

export interface ProgramEntry { id: string; name: string; range: { start: number; end: number } | null; /** A Hoody system program (the daemon's hoody_kit). */ system?: boolean }
export type SnapState = { busy: true } | { big: true } | { text: string; at: number } | null;
export interface ProgramsState { list: ProgramEntry[]; current: ProgramEntry | null; snap: SnapState }
/** How a program stands, as the Programs page reads it (core programModel): its state, and the last end when one is known. */
export interface ProgramEnd { state: NonNullable<ReturnType<typeof programModel>>['rows'][number]['state']; exit: number | null; at: number | null }

export type OutState = { busy: true } | { err: 'failed' | 'needs_update' | 'gone' } | { out: R.ExecOutput };

export interface TextLine { key: string; vars?: Record<string, string | number> }
export type ExportState =
  | { status: 'idle' }
  | { status: 'working'; rows: number }
  | { status: 'done'; lines: TextLine[]; saved: boolean }
  | { status: 'error'; key: string };

export interface Snapshot {
  v: ViewState;
  items: ListItem[];
  loading: boolean;
  /** Still loading, and the read of this list was told to slow down: it waits its turn and is sent once more. The rows
   *  shown so far are not the whole list yet. True for the first seconds of the wait only (see `waitUntil`). */
  waiting: boolean;
  /** The wait has gone on for a while and the list read is still held back: when it is sent again (clock ms). Then the
   *  page says so, with Try again, instead of "still reading". Null otherwise. */
  waitUntil: number | null;
  err: ErrState | null;
  /** A one-off note (a string key), e.g. the hand-off could not be reopened. */
  note: string | null;
  stats: StatsView | null;
  groups: R.Groups | null;
  spike: { ms: number; count: number } | null;
  tooBig: boolean;
  chgFailed: boolean;
  /** The computer has just been started and does not answer everywhere yet: the reads are sent again by themselves. */
  starting?: boolean;
  skippedChanges: boolean;
  liveOn: boolean;
  liveNote: 'paused' | 'idle' | 'hidden' | 'private' | null;
  held: boolean;
  asOf: number | null;
  /** Live rows waiting behind "Jump to newest", of those the list will show. */
  newCount: number;
  moreOlder: boolean;
  moreNewer: boolean;
  olderBusy: boolean;
  /** Show newer was pressed and its lines are on their way. */
  newerBusy?: boolean;
  /** Rows shown (not dividers) and whether more exist. */
  rows: number;
  moreRows: boolean;
  /** The search behind the list ended before the oldest entry: Show older searches on, and an empty list is not "no match". */
  unfinished: boolean;
  /** Some rows came without their details (the answer was too large with them). */
  dataOmitted: boolean;
  /** Account activity: the read looked at only this many of the range's newest entries (rules accountCut), so older ones are in no
   *  page. null: at all of them. */
  newestOnly: number | null;
  programs: ProgramsState | null;
  /** How the shown program stands; null: not known. */
  programEnd: ProgramEnd | null;
  outs: Readonly<Record<string, OutState>>;
  exporting: ExportState;
  /** Counts up on "Jump to newest": the list scrolls to the top. */
  jump: number;
  saved: R.Storable[];
  stripClosed: boolean;
  running: boolean;
  /** The time line: everything in the window, whatever Result the list below is narrowed to. Null until it is counted. */
  over: Overview | null;
  /** The time line's own read (a view narrowed to problems) is on its way. */
  overWaits: boolean;
  /** The computer's changes in the window (a program started, a restart), oldest first: marks on the time line. Kept like `over`. */
  turns: readonly DataItem[];
}

/** One bar of the time line. */
export interface Bar { ms: number; all: number; failed: number; problems: number }
/** What happened over the window, for the time line: it stays while only Result changes. */
export interface Overview {
  sinceMs: number;
  untilMs: number;
  width: number;
  bars: readonly Bar[];
  stats: StatsView;
  groups: R.Groups | null;
  spike: { ms: number; count: number } | null;
}

export interface Deps {
  api: LogsApi;
  computer: Computer;
  initial?: ViewState;
  prefs: PrefStore;
  t: Tx;
  clock?: R.Clock;
  now?: () => number;
  visible?: () => boolean;
  online?: () => boolean;
  /** The page was opened from a file (data.web fileOriginPage); absent = never. */
  fileOrigin?: () => boolean;
  /** The computer is starting, or was a moment ago; absent = never. */
  starting?: () => boolean;
}

/** The waits between the reads of a computer that has just been started: about 20 s in all. */
const STARTING_MS = [1_500, 3_000, 6_000, 10_000] as const;
/** What a read says when nobody is there to answer it yet. */
const notThere = (e: unknown): boolean => {
  const p = R.problem(e);
  return p.code === 'unavailable' || p.code === 'unreachable' || (p.code === 'failed' && (p.status === 502 || p.status === 503 || p.status === 504));
};

export interface Logs {
  get(): Snapshot;
  subscribe(fn: () => void): () => void;
  /** The view from the URL; a changed one starts a new query at once. */
  setView(v: ViewState): void;
  refresh(): void;
  around(ms: number): void;
  older(): void;
  newer(): void;
  startLive(): void;
  stopLive(why?: Snapshot['liveNote']): void;
  toggleLive(): void;
  /** The list is scrolled or a row is open: new Live rows wait behind the pill. */
  setReading(reading: boolean): void;
  jumpToNewest(): void;
  /** Reads a run's recent output when its row opens. */
  loadOutput(it: DataItem): void;
  setStrip(closed: boolean): void;
  /** 'name' when the name is empty, 'kept' when the browser refused the write (nothing saved). */
  saveView(name: string): true | 'name' | 'kept';
  /** Removes the saved views of these names; one saved since they were read (in another tab) stays. */
  clearViews(names: readonly string[]): boolean;
  startExport(o: { format: X.Format; all: boolean; ips: boolean; addresses?: boolean }): void;
  cancelExport(): void;
  resetExport(): void;
  /** What Explain reads for the given rows (newest first), as export entries. */
  explainEntries(items: DataItem[]): X.Entry[];
  readonly api: LogsApi;
  readonly computer: Computer;
  dispose(): void;
}

interface Mark { k: string; at: number; div: 'gap' | 'reset' | 'overflow' }

/** A failed read that has nothing to keep beside it: the page shows its error alone (no summary sentence). Programs whose
 *  inventory is kept show it with the failure in a band over it, so their subtitle stays. */
export const errorAlone = (s: Snapshot): boolean => !!s.err && !s.items.length && !(s.v.source === 'programs' && !!s.programs);

export function createLogs(d: Deps): Logs {
  const { api, computer } = d;
  const clock = d.clock || R.defaultClock();
  const now = d.now || (() => Date.now());
  const SCHED = R.createScheduler({ clock });
  const cid = computer.id;
  const fns = new Set<() => void>();
  const timers: unknown[] = [];
  let dead = false;
  let q = 0;
  let qac: AbortController | null = null;
  let seq = 0;
  let loaded = false;

  // ── the state of the current query ─────────────────────────────────────────────────
  let v: ViewState = normalizeView(d.initial || DEFAULT_VIEW);
  let P: R.Predicate | null = null;
  let win: R.LogWindow | null = null;
  let side: DataItem[] = [];
  let sideMore = false;
  /** Runs of this query were left out at the list's cap: the list, and an export of it, are not the whole range. Reset with the query. */
  let sideCut = false;
  let sidePage = 0;
  /** An account answer of this query left older entries of the range out (rules accountCut). Reset with the query. */
  let newestOnly: number | null = null;
  let more: string | number | null = null;
  let marks: Mark[] = [];
  let stats: StatsView | null = null;
  let groups: R.Groups | null = null;
  let spikeAt: { ms: number; count: number } | null = null;
  let over: Overview | null = null;
  /** The view `over` belongs to, Result left out. */
  let overFor = '';
  let overWaits = false;
  let turns: DataItem[] = [];
  let turnsFor = '';
  let turnsRead = false;
  let err: ErrState | null = null;
  let note: string | null = null;
  let loading = false;
  /** The current query's list read was answered "too many reads" and waits to be sent again (kget); `slowKey` is the
   *  computer and program it waits on, `slowUntil` is set once the wait has lasted WAIT_SAY_MS. */
  let slowed = false;
  let slowKey = '';
  let slowUntil: number | null = null;
  let tooBig = false;
  /** Some page of this query came with rows that lack their details (the answer said dataOmitted). */
  let noDetails = false;
  let chgFailed = false;
  /** Reads of this query that wait for a computer which is still starting (patient). */
  let comesUp = 0;
  let parts: R.Parts | null = null;
  let olderBusy = false;
  let newerBusy = false;
  let progs: ProgramEntry[] | null = null;
  let programs: ProgramsState | null = null;
  let ends = new Map<string, ProgramEnd>();
  // A program the opening view names (a link) is an explicit request: a missing one says so, never falls back silently.
  let wantProg: string | null = v.source === 'programs' && v.program ? v.program : null;
  let outs: Record<string, OutState> = {};
  let exporting: ExportState = { status: 'idle' };
  let exportAc: AbortController | null = null;
  let jump = 0;
  /** Live is wanted on this query (the ticket) but its list has not answered: the stream starts once the window is
   *  ready (Jump to newest from a held window, or Live turned on during the read). Turning Live off drops it. */
  let liveAfter: number | null = null;
  /** This query's list has answered and the window holds its rows: Live may resume from it. */
  let ready = false;
  // Live
  let live: L.Live | null = null;
  let liveOn = false;
  let liveNote: Snapshot['liveNote'] = null;
  let held = false;
  let asOf: number | null = null;
  let reading = false;
  let buffered: R.Row[] = [];
  /** The gap divider for live rows the held buffer had no room for (one per buffer; it moves up as more are left out). */
  let bufGap: Mark | null = null;
  const fresh = new Map<string, number>();
  let freshTimer: unknown = null;
  let snap: Snapshot | null = null;
  let itemsMemo: { key: unknown; items: ListItem[] } | null = null;
  const tokens = new WeakMap<R.Row, string>();

  const running = computer.running;
  const prefs = (): Prefs => { try { return d.prefs.read() || {}; } catch { return {}; } };
  // A record from before URL-only views may still hold a last view: it is never read, and the controller's next write drops it.
  const savePrefs = (p: Prefs): boolean => { delete (p as Prefs & { last?: unknown }).last; try { return d.prefs.write(p); } catch { return false; } };

  const alive = (t?: number): boolean => !dead && (t === undefined || t === q);
  function emit(): void {
    if (dead) return;
    snap = null;
    for (const f of [...fns]) f();
  }
  function later(ms: number, f: () => void): unknown {
    const id = clock.setTimeout(() => { const i = timers.indexOf(id); if (i >= 0) timers.splice(i, 1); if (alive()) f(); }, ms);
    timers.push(id);
    return id;
  }

  // ── reads ──────────────────────────────────────────────────────────────────────────
  function kget(kit: 'logs' | 'exec' | 'daemon', prio: R.Prio, path: string | null, sig?: AbortSignal): Promise<unknown> {
    if (path === null) return Promise.reject({ code: 'failed', notSent: true });
    const my = q, key = cid + '|' + kit;
    const sent = SCHED.run(key, prio, (sg) => {
      // The held list read goes out again after the band named its time: that time is past, so the page is plain loading.
      if (prio === 'list' && alive(my) && slowed && slowUntil !== null) { slowed = false; slowUntil = null; emit(); }
      return Promise.resolve(api.kit(kit, path, { signal: sg })).then(undefined, prio === 'list' ? (e: unknown) => slow(my, key, e) : undefined);
    }, { signal: sig });
    // The list read answered (after a wait or not): nothing is held back any more, whatever else still loads.
    return prio === 'list' ? sent.then((r) => { if (alive(my) && slowed) { slowed = false; slowUntil = null; emit(); } return r; }) : sent;
  }
  /** The list read was answered "too many reads": it is sent once more after a wait (rules.ts). While the query is still
   *  loading the page says it is still reading, so the rows that came first (another source's) are never taken for the
   *  whole list. Only the list read counts: the counts and the kinds of problem are extras, and their wait says nothing
   *  about the rows. After WAIT_SAY_MS of waiting the snapshot names the time of the next try instead. */
  function slow(my: number, key: string, e: unknown): never {
    if (alive(my) && loading && !slowed && R.problem(e).code === 'rate_limited') {
      slowed = true; slowKey = key; slowUntil = null;
      emit();
      later(WAIT_SAY_MS, () => {
        if (my !== q || !slowed || !loading || err) return;
        const wait = SCHED.state(slowKey).waitMs;
        // Sent again and only slow to answer: that is plain loading. Still held back: say until when.
        if (wait > 0) slowUntil = clock.now() + wait; else slowed = false;
        emit();
      });
    }
    throw e;
  }
  const aget = (scope: 'realm' | 'base', path: string | null, sig?: AbortSignal): Promise<unknown> => (path === null ? Promise.reject({ code: 'failed', notSent: true }) : api.side(scope, path, { signal: sig }));

  // ── a new query ────────────────────────────────────────────────────────────────────
  function stopLiveQuiet(): void {
    if (live) { live.stop(); live = null; }
    liveOn = false;
    held = false;
    buffered = [];
    bufGap = null;
  }

  function run(): void {
    if (dead) return;
    stopLiveQuiet();
    liveNote = null;
    if (qac) qac.abort();
    qac = new AbortController();
    const my = ++q;
    const sig = qac.signal;
    const view = v;
    win = R.createWindow();
    side = []; sideMore = false; sideCut = false; newestOnly = null; sidePage = 0; more = null; marks = []; outs = {};
    stats = null; groups = null; spikeAt = null; err = null; parts = null; loading = true; slowed = false; slowUntil = null; tooBig = false; noDetails = false; chgFailed = false; comesUp = 0; olderBusy = false; newerBusy = false; asOf = null;
    programs = view.source === 'programs' ? programs : null;
    const overKey = JSON.stringify([view.source, view.window, view.search, view.bot, view.address]);
    if (overKey !== overFor) { over = null; overFor = overKey; }
    // The changes belong to the window alone: a search or a Result narrows the lines, never what was changed just before them.
    const turnsKey = JSON.stringify([view.source, view.window]);
    if (turnsKey !== turnsFor) { turns = []; turnsRead = false; turnsFor = turnsKey; }
    ready = false;
    P = null;
    const pr = view.source === 'programs' ? { ok: true as const, P: null } : R.predicate({ source: view.source, severity: view.severity, window: view.window, search: view.search, botUrl: view.bot, address: view.address }, now());
    if (!pr.ok) { loading = false; err = { code: pr.code === 'search_too_long' ? 'tooLong' : 'failed' }; emit(); return; }
    P = pr.P;
    emit();
    if (d.online && d.online() === false) { loading = false; err = { code: 'offline' }; emit(); return; }
    const needs = isKit(view.source) || view.source === 'programs' || view.source === 'scripts' || view.source === 'helper';
    if (needs && !running) { loading = false; err = { code: 'stopped' }; emit(); return; }
    const job = isKit(view.source) ? loadKit(my, sig) : view.source === 'changes' ? loadSide(my, 'changes') : view.source === 'account' ? loadSide(my, 'account')
      : view.source === 'programs' ? loadPrograms(my, sig) : view.source === 'scripts' ? loadScripts(my, sig) : loadHelper(my, sig);
    // A kit source's job rejects only from its logs-service list read (loadKit keeps a failed Changes read as chgFailed).
    job.then(() => { if (alive(my)) { loading = false; if (liveAfter === my) liveAfter = null; emit(); } }, (e) => fail(my, e, isKit(view.source)));
  }

  /** `logsRead`: the failed read was the computer's logs service's (only that can be the served-Hub hand-off). */
  function fail(my: number, e: unknown, logsRead = false): void {
    if (!alive(my)) return;
    if (liveAfter === my) liveAfter = null;
    const c = errOf(e, running);
    if (!c) return;
    loading = false;
    err = logsRead ? servedOnlyOf(c, v.source, !!d.fileOrigin && d.fileOrigin(), servedRoute(v, computer)) : c;
    emit();
  }

  /** A computer that has just been started answers for some programs later than for others. Until then a read that found nobody
   *  there is sent again by itself, and the page says that the computer is still starting; a failure is said only if it lasts. */
  async function patient<T>(my: number, read: () => Promise<T>): Promise<T> {
    let why: unknown;
    for (const ms of STARTING_MS) {
      try {
        return await read();
      } catch (e) {
        if (!alive(my) || !d.starting?.() || !notThere(e)) throw e;
        why = e;
      }
      comesUp++;
      emit();
      await new Promise<void>((go) => { later(ms, go); });
      // Another view was opened meanwhile, or the list has said what failed: nothing more is sent for this one.
      if (!alive(my)) throw why;
      comesUp--;
      if (err) throw why;
    }
    return read();
  }

  function loadKit(my: number, sig: AbortSignal): Promise<unknown> {
    const p = P as R.Predicate;
    parts = R.parts(p);
    const list = patient(my, () => R.readPage((l) => kget('logs', 'list', R.kitPath(p, null, l), sig), PAGE)).then((r) => {
      if (!alive(my)) return;
      if (r.skipped) { tooBig = true; if (liveAfter === my) liveAfter = null; return; }
      const reply = r.reply as R.KitReply | null;
      const entries = R.entriesOf(reply);
      const goOn = R.unfinishedAt(reply);
      // Not a list answer (no `entries` list), or one that counts rows in the range and lists none: an unreadable read
      // (Retry), never "nothing happened". An unfinished search may list none: its total is only the most there can be.
      if (!entries || (!entries.length && goOn === null && typeof reply?.total === 'number' && reply.total > 0)) { liveAfter = null; err = { code: 'failed' }; emit(); return; }
      const got = (win as R.LogWindow).reset(entries, { limit: r.limit, goOn, ...(typeof reply?.total === 'number' ? { total: reply.total } : {}) });
      noDetails = reply?.dataOmitted === true;
      // Rows came back but none could be read: the window has nothing to anchor Older on, and the range is not empty.
      // That is an incomplete read (Retry), never "nothing happened".
      if (got.malformed > 0 && !(win as R.LogWindow).rows().length) { liveAfter = null; err = { code: 'failed' }; emit(); return; }
      ready = true;
      emit();
      // Live resumes from the loaded window: a row it brings is never wiped by this reset.
      if (liveAfter === my) { liveAfter = null; startLive(); }
    });
    chgFailed = false;
    const chg = parts.parts.includes('changes') ? patient(my, () => loadSide(my, 'changes')).then(undefined, (e) => {
      const c = R.problem(e);
      if (alive(my) && c.code !== 'aborted' && c.code !== 'stale') { chgFailed = true; emit(); }
    }) : Promise.resolve();
    patient(my, () => kget('logs', 'stats', R.statsPath(p, now()), sig)).then((r) => readStats(my, r as Record<string, unknown>, sig), () => { /* the list says what failed */ });
    overWaits = false;
    if (v.severity !== 'all' && !over) loadOver(my, sig);
    if (v.source === 'everything' && !turnsRead && !parts.parts.includes('changes')) loadTurns(my, sig);
    return Promise.all([list, chg]);
  }

  /** The list leaves the changes out (a search, a Result): the time line reads them for itself, once per window. */
  function loadTurns(my: number, sig: AbortSignal): void {
    aget('realm', R.changesPath(P as R.Predicate, cid, { limit: PAGE }), sig).then((r) => {
      const rows = R.sideList('changes', r);
      if (!alive(my) || !rows) return;
      turns = rows.flatMap((raw): DataItem[] => {
        if (!raw || raw.id == null) return [];
        const x = R.norm(raw), at = Date.parse(String(x.created_at));
        return at === at ? [{ k: 'c' + String(raw.id), kind: 'changes', row: x, t: at, id: raw.id as string | number }] : [];
      }).sort((a, b) => a.t - b.t);
      turnsRead = true;
      emit();
    }, () => { /* the time line stands without its marks */ });
  }

  /** The bars of one stats answer, its problems as `counts` has them (failed ones included). */
  function overOf(r: Record<string, unknown>, p: R.Predicate, x: StatsView, counts: readonly number[], failed: readonly number[], sp: Overview['spike'], g: R.Groups | null): Overview {
    const width = R.bucketMs(p, now()), all = R.volumes(r);
    const bars = R.series(r, p).flatMap((b, i): Bar[] => {
      const bad = failed[i] ?? 0;
      return typeof b.startMs === 'number' ? [{ ms: b.startMs, all: all[i] ?? 0, failed: bad, problems: Math.max(0, (counts[i] ?? 0) - bad) }] : [];
    });
    return { sinceMs: p.sinceMs, untilMs: p.untilMs ?? now(), width, bars, stats: x, groups: g, spike: sp };
  }

  /** The list is narrowed to problems or failures from the start (a link): the time line still shows the whole window. */
  function loadOver(my: number, sig: AbortSignal): void {
    const whole = R.predicate({ source: v.source, severity: 'all', window: v.window, search: v.search, botUrl: v.bot, address: v.address }, now());
    const bad = R.predicate({ source: v.source, severity: 'problems', window: v.window, search: v.search, botUrl: v.bot, address: v.address }, now());
    if (!whole.ok || !bad.ok) return;
    const lv = v.source === 'bots' || v.source === 'decisions';
    overWaits = true;
    Promise.all([
      kget('logs', 'stats', R.statsPath(whole.P, now()), sig),
      R.readPage((l) => kget('logs', 'stats', R.kitPath(bad.P, null, l), sig), 1000),
    ]).then(([raw, page]) => {
      if (!alive(my)) return;
      const r = raw as Record<string, unknown>, reply = page.skipped ? null : (page.reply as R.KitReply);
      const ser = R.series(r, whole.P), failed = ser.reduce((n, b) => n + b.failed, 0);
      const x = lv ? { problems: ser.reduce((n, b) => n + b.problems, 0), counts: ser.map((b) => b.problems), exact: true } : R.recount(reply, ser, failed);
      const least = R.unfinished(r) || !x.exact;
      const sp = least ? null : R.spike(x.counts), at = sp ? ser[sp.index]?.startMs : undefined;
      over = overOf(r, whole.P, { total: Number(r.total) || 0, failed, problems: x.problems, ...(least ? { atLeast: true as const } : {}) }, x.counts, ser.map((b) => b.failed), sp && typeof at === 'number' ? { ms: at, count: sp.count } : null, reply ? R.groups(reply, bad.P) : null);
      overWaits = false;
      emit();
    // No time line then: the list below stands on its own.
    }, () => { if (alive(my)) { overWaits = false; emit(); } });
  }

  function readStats(my: number, r: Record<string, unknown>, sig: AbortSignal): void {
    if (!alive(my)) return;
    const f = r && Array.isArray(r.features) ? (r.features as string[]) : [];
    if (['filters2', 'beforeId', 'buckets', 'retention'].some((x) => !f.includes(x))) { err = { code: 'update' }; loading = false; emit(); return; }
    const lv = v.source === 'bots' || v.source === 'decisions';
    const c = ((lv ? r.byLevel : r.byStatusClass) || {}) as Record<string, number>;
    const failed = (lv ? c.error : c['5xx']) || 0, rest = (lv ? c.warn : c['4xx']) || 0;
    const ser = R.series(r, P as R.Predicate);
    const publish = (problems: number, counts: number[], known: boolean): void => {
      // Only Problems lists nothing but problems: its total is their number.
      const total = v.severity === 'problems' ? problems : Number(r.total) || 0;
      stats = { total, failed, problems, retention: r.retention, ...(R.unfinished(r) || !known ? { atLeast: true as const } : {}) };
      // Counts of an unfinished search leave the older buckets at 0, which would make the newest one look like a spike.
      const sp = R.unfinished(r) ? null : R.spike(counts);
      const at = sp ? ser[sp.index] : undefined;
      spikeAt = sp && at && typeof at.startMs === 'number' ? { ms: at.startMs, count: sp.count } : null;
      if (v.severity === 'all') over = overOf(r, P as R.Predicate, stats, counts, ser.map((b) => b.failed), spikeAt, groups ?? (failed + rest ? over?.groups ?? null : null));
      emit();
    };
    // 4xx visits may be answered refusals (rules.ts answered), which the counts by status class cannot tell: the problem
    // rows do, so the numbers wait for them and never call a healthy computer troubled first.
    const open = !lv && rest > 0 && v.severity !== 'failed';
    if (!open) publish(failed + rest, ser.map((b) => b.problems), true);
    if (!(failed + rest) || (v.severity !== 'all' && !open)) return;
    const g = R.predicate({ source: v.source, severity: 'problems', window: v.window, search: v.search, botUrl: v.bot, address: v.address }, now());
    if (!g.ok) return;
    const settle = (reply: R.KitReply | null): void => {
      if (!open) return;
      const x = R.recount(reply, ser, failed);
      publish(x.problems, x.counts, x.exact);
    };
    R.readPage((l) => kget('logs', 'stats', R.kitPath(g.P, null, l), sig), 1000).then((rp) => {
      if (!alive(my)) return;
      if (rp.skipped) { settle(null); return; }
      if (v.severity === 'all') groups = R.groups(rp.reply as R.KitReply, g.P);
      settle(rp.reply as R.KitReply);
      if (over && v.severity === 'all') over = { ...over, groups };
      emit();
    }, () => { if (alive(my)) settle(null); });
  }

  // Changes (realm host, offset pages) and account activity (base host, pages), newest first.
  function loadSide(my: number, kind: 'changes' | 'account'): Promise<void> {
    const p = P as R.Predicate;
    const page = sidePage;
    const path = kind === 'changes' ? R.changesPath(p, cid, { limit: PAGE, offset: page * PAGE }) : R.accountPath(p, { page: page + 1, limit: 100 });
    return aget(kind === 'changes' ? 'realm' : 'base', path, qac ? qac.signal : undefined).then((r) => {
      if (!alive(my)) return;
      const rows = R.sideList(kind, r);
      if (!rows) throw { code: 'failed' };
      if (kind === 'account') newestOnly = R.accountCut(r) ?? newestOnly;
      const seen = new Set<unknown>(side.map((x) => x.id));
      for (const raw of rows) {
        if (!raw || raw.id == null || seen.has(raw.id)) continue;
        if (side.length >= MAX_SIDE) { sideCut = true; continue; }
        seen.add(raw.id);
        const x = R.norm(raw);
        const t = Date.parse(String(x.created_at));
        if (t === t) side.push({ k: (kind === 'changes' ? 'c' : 'a') + String(raw.id), kind, row: x, t, id: raw.id as string | number });
      }
      if (kind === 'changes') { turns = side.filter((x) => x.kind === 'changes').sort((a, b) => a.t - b.t); turnsRead = true; }
      sideAt(rows.length >= (kind === 'changes' ? PAGE : 100));
      sidePage = page + 1;
      emit();
    });
  }

  function older(): void {
    if (!alive() || olderBusy) return;
    const my = q, src = v.source, sig = (qac as AbortController).signal, jobs: Promise<unknown>[] = [];
    // Each job rejects with its read's error and whether that read was the logs service's: the first failure decides.
    const from = (logsRead: boolean) => (e: unknown): Promise<never> => Promise.reject({ e, logsRead });
    olderBusy = true;
    // This read says for itself whether it failed: an earlier refusal does not outlive one that works.
    if (err && err.code !== 'update') err = null;
    emit();
    const anchor = win ? win.beforeId() : null;
    // An older page needs a place to read before, the oldest row or where an unfinished search stopped: a window with
    // neither asks nothing (never beforeId=null).
    const at = win ? win.olderFrom() : null;
    if (isKit(src) && win && win.state().moreOlder && at !== null) {
      jobs.push(R.readPage((l) => kget('logs', 'older', R.kitPath(P as R.Predicate, { beforeId: at }, l), sig), PAGE).then((r) => {
        if (!alive(my)) return;
        if (r.skipped) { tooBig = true; return; }
        // Not a list answer: a failed read (what is shown stays, Older stays offered), never the end of the list.
        const entries = R.entriesOf(r.reply);
        if (!entries) throw { code: 'failed' };
        const goOn = R.unfinishedAt(r.reply);
        // A search that does not get further would be asked for the same place forever.
        if (goOn !== null && goOn >= at) throw { code: 'failed' };
        (win as R.LogWindow).older(entries, { limit: r.limit, anchor, goOn });
        if ((r.reply as R.KitReply).dataOmitted === true) noDetails = true;
      }).then(undefined, from(true)));
    }
    if (sideMore) jobs.push((src === 'scripts' ? loadScripts(my, sig) : src === 'helper' ? loadHelper(my, sig) : loadSide(my, src === 'account' ? 'account' : 'changes')).then(undefined, from(false)));
    Promise.all(jobs).then(() => { if (alive(my)) { olderBusy = false; emit(); } }, (x: { e: unknown; logsRead: boolean }) => { if (alive(my)) { olderBusy = false; fail(my, x.e, x.logsRead); } });
  }

  function newer(): void {
    // One read at a time: a second press would ask for the same lines again.
    if (!alive() || !win || newerBusy) return;
    const my = q, a = win.afterId(), at = win.newerFrom();
    newerBusy = true;
    emit();
    R.readPage((l) => kget('logs', 'list', R.kitPath(P as R.Predicate, { afterId: at as number }, l), (qac as AbortController).signal), PAGE).then((r) => {
      if (!alive(my)) return;
      if (r.skipped) { newerBusy = false; emit(); return; }
      const entries = R.entriesOf(r.reply);
      if (!entries) throw { code: 'failed' };
      const goOn = R.unfinishedAt(r.reply);
      if (goOn !== null && goOn <= (at as number)) throw { code: 'failed' };
      (win as R.LogWindow).newer(entries, { limit: r.limit, anchor: a, goOn });
      if ((r.reply as R.KitReply).dataOmitted === true) noDetails = true;
      newerBusy = false;
      emit();
    }).then(undefined, (e) => { if (alive(my)) { newerBusy = false; fail(my, e, true); } });
  }

  // ── programs, scripts, the AI helper ───────────────────────────────────────────────
  function loadPrograms(my: number, sig: AbortSignal): Promise<void> {
    // null: an answer that is not an inventory (no `programs` list, or rows none of which can be read). It is a failed
    // read, kept from the cache: only a list that is really empty says the last program is gone.
    const list: Promise<ProgramEntry[] | null> = progs ? Promise.resolve(progs) : kget('daemon', 'list', '/api/v1/daemon/programs', sig).then((r) => {
      const rr = r as { programs?: unknown } | null;
      if (!rr || !Array.isArray(rr.programs)) return null;
      const rows = (rr.programs as Record<string, unknown>[]).filter((x) => x && (typeof x.id === 'number' || typeof x.id === 'string') && R.plain(String(x.id)));
      if (rr.programs.length && !rows.length) return null;
      return (progs = rows.map((x) => {
        const pr = x.port_range as { start?: unknown; end?: unknown } | undefined;
        return { id: String(x.id), name: R.norm({ n: String(x.name || x.id) }).n.slice(0, 80), range: pr && typeof pr.start === 'number' && typeof pr.end === 'number' ? { start: pr.start, end: pr.end } : null, system: x.hoody_kit === true };
      }));
    });
    // How they stand, beside the output and never in its way: without an answer the page only does not say how one ended.
    kget('daemon', 'list', '/api/v1/daemon/programs/overview', sig).then((r) => {
      const m = programModel(r, now());
      if (!alive(my)) return;
      ends = new Map((m?.rows ?? []).filter((x) => x.scope !== 'temporary').map((x) => [x.id, { state: x.state, exit: x.exitCode ?? x.stop?.exit ?? null, at: x.stop?.at ?? null }]));
      emit();
    }, () => { if (alive(my) && ends.size) { ends = new Map(); emit(); } });
    return list.then((l) => {
      if (!alive(my)) return;
      // Not an inventory: the read failed, and what was shown stays (it is not proof the program was removed).
      if (l === null) { err = { code: 'failed' }; return; }
      // An empty inventory clears the program and its output: a removed program's last output is never shown as current.
      if (!l.length) { programs = null; err = { code: 'noPrograms' }; return; }
      // The exact ID wins. A name is a fallback only for a choice kept from before, never for a hand-off.
      const want = v.program;
      const cur = l.find((x) => x.id === want) || (wantProg === null ? l.find((x) => x.name === want) : null) || (l[0] as ProgramEntry);
      if (wantProg !== null) { if (cur.id !== wantProg) note = 'prog.gone'; wantProg = null; }
      v = { ...v, program: cur.id };
      if (cur.range && !(v.port !== null && v.port >= cur.range.start && v.port <= cur.range.end)) v = { ...v, port: cur.range.start };
      if (!cur.range) v = { ...v, port: null };
      // The output shown stays until the new read answers; snapshotOf keeps it on a failure only for the same request.
      programs = { list: l, current: cur, snap: programs ? programs.snap : null };
      return snapshotOf(my, sig, cur, SNAP_LINES);
    });
  }

  // The request the shown output answered (program, channel, port): a failed read keeps that output only for the same one.
  let snapFor = '';
  function snapshotOf(my: number, sig: AbortSignal, cur: ProgramEntry, lines: number, kept?: SnapState): Promise<void> {
    const key = JSON.stringify([cur.id, v.chan, v.port]);
    const shown = programs ? programs.snap : null;
    const before: SnapState = kept !== undefined ? kept : shown && 'text' in shown && snapFor === key ? shown : null;
    programs = { list: programs ? programs.list : progs || [], current: cur, snap: { busy: true } };
    emit();
    return kget('daemon', 'list', R.programPath({ id: cur.id, channel: v.chan, lines, port: v.port }), sig).then((r) => {
      if (!alive(my)) return;
      const text = S.stripSnapshot(String((r as { logs?: unknown } | null)?.logs || ''));
      programs = { list: (programs as ProgramsState).list, current: cur, snap: { text, at: now() } };
      snapFor = key;
      emit();
    }, (e) => {
      if (!alive(my)) throw e;
      // A failed read is not still loading: the last output of this same request stays (or none), and the error is shown
      // over it, never a skeleton that waits for nothing.
      if (R.problem(e).code !== 'too_large') { programs = { list: (programs as ProgramsState).list, current: cur, snap: before }; throw e; }
      if (lines > 500) return snapshotOf(my, sig, cur, Math.floor(lines / 4), before);
      programs = { list: (programs as ProgramsState).list, current: cur, snap: { big: true } };
      emit();
    });
  }

  function loadScripts(my: number, sig: AbortSignal): Promise<void> {
    if (!v.script) { err = { code: 'scriptPick' }; return Promise.resolve(); }
    const path = R.scriptsPath(P as R.Predicate, { script: v.script, limit: 100, before: more === null ? null : String(more) });
    return kget('exec', 'list', path, sig).then((r) => {
      if (!alive(my)) return;
      const w = r as { data?: { executions?: unknown; next?: unknown } } | { executions?: unknown; next?: unknown } | null;
      const dd = ((w && 'data' in w && w.data ? w.data : w) || {}) as { executions?: unknown; next?: unknown };
      const rows = Array.isArray(dd.executions) ? (dd.executions as R.Row[]) : [];
      const seen = new Set(side.map((x) => x.k));
      for (const raw of rows) {
        if (!raw || typeof raw.executionId !== 'string' || seen.has('x' + raw.executionId)) continue;
        const x = R.norm(raw);
        const t = Date.parse(String(x.receivedAt));
        if (t !== t) continue;
        // A run the list has no room for is remembered as left out: nothing may call the list (or its export) complete.
        if (side.length >= MAX_SIDE) { sideCut = true; continue; }
        seen.add('x' + raw.executionId);
        side.push({ k: 'x' + raw.executionId, kind: 'script', row: x, t, id: raw.executionId });
      }
      more = typeof dd.next === 'string' && dd.next ? dd.next : null;
      sideAt(more !== null);
      emit();
    }, (e) => {
      const c = R.problem(e);
      if (c.code === 'failed' && (c.status === 404 || c.status === 405)) { err = { code: 'scriptUpdate' }; return; }
      throw e;
    });
  }

  /** The agent's own log (the AI helper), already scrubbed by the agent, newest first by seq. */
  function loadHelper(my: number, sig: AbortSignal): Promise<void> {
    const path = R.helperPath(P as R.Predicate, { before_seq: typeof more === 'number' ? more : null, limit: PAGE });
    if (!path) return Promise.reject({ code: 'failed' });
    return api.helper(path, { signal: sig }).then((r) => {
      if (!alive(my)) return;
      const rr = r as { entries?: unknown } | null;
      const seen = new Set(side.map((x) => x.k));
      for (const raw of rr && Array.isArray(rr.entries) ? (rr.entries as R.Row[]) : []) {
        if (!raw || typeof raw.seq !== 'number' || seen.has('h' + raw.seq)) continue;
        const x = R.norm(raw);
        const t = Date.parse(String(x.time || x.ts));
        if (t !== t) continue;
        if (side.length >= MAX_SIDE) { sideCut = true; continue; }
        seen.add('h' + raw.seq);
        side.push({ k: 'h' + raw.seq, kind: 'helper', row: x, t, id: raw.seq });
      }
      more = R.helperNext(rr, PAGE);
      sideAt(more !== null);
      emit();
    });
  }

  /** Paging of a cursor source stops at the list's cap: more pages behind a full list are left out, and the list says so. */
  function sideAt(hasMore: boolean): void {
    if (hasMore && side.length >= MAX_SIDE) sideCut = true;
    sideMore = hasMore && side.length < MAX_SIDE;
  }

  /** One run's recent output, read when its row opens: scrubbed by rules.execOutput and always labelled "may be incomplete". */
  function loadOutput(it: DataItem): void {
    if (!alive() || it.kind !== 'script' || typeof it.id !== 'string') return;
    const cur = outs[it.k];
    if (cur && ('busy' in cur || 'out' in cur)) return;
    const my = q;
    const body = R.execReadBody({ executionId: it.id });
    if (!body) { outs = { ...outs, [it.k]: { err: 'gone' } }; emit(); return; }
    outs = { ...outs, [it.k]: { busy: true } };
    emit();
    api.execRead(body, { signal: (qac as AbortController).signal }).then((r) => {
      const out = R.execOutput(r as { lines?: unknown; totalLines?: unknown });
      outs = { ...outs, [it.k]: out ? { out } : { err: 'failed' } };
    }, (e) => {
      const c = R.problem(e);
      if (c.code === 'aborted' || c.code === 'stale') return;
      outs = { ...outs, [it.k]: { err: (e as { status?: number })?.status === 404 || (e as { status?: number })?.status === 405 ? 'needs_update' : 'failed' } };
    }).then(() => { if (alive(my)) emit(); });
  }

  // ── Live ───────────────────────────────────────────────────────────────────────────
  function flushRows(rows: R.Row[]): void {
    const w = win as R.LogWindow;
    const r = w.live(rows);
    held = !!r.held;
    const at = now();
    if (!r.held) for (const row of rows) { const k = keyOf(row); fresh.set(k, at); }
    // Rows that came while the timer ran are newer than its cut: it runs again for them, so every "new" tint fades.
    if (fresh.size && freshTimer === null) freshTimer = later(FRESH_MS + 50, function fade() { freshTimer = null; const cut = now() - FRESH_MS; for (const [k, t] of fresh) if (t <= cut) fresh.delete(k); if (fresh.size) freshTimer = later(FRESH_MS + 50, fade); itemsMemo = null; emit(); });
    itemsMemo = null;
  }
  /** Live rows grow the time line's last bars, so it moves with the list. */
  function overLive(rows: R.Row[]): void {
    if (!over || !P) return;
    const o = over, bars = o.bars.slice();
    let { total, failed, problems } = o.stats;
    for (const row of rows) {
      if (typeof row.tsMs !== 'number' || row.tsMs < o.sinceMs) continue;
      const kind = R.outcome(row, v.source), bad = kind === 'failed', odd = kind === 'problem';
      const ms = o.sinceMs + Math.floor((row.tsMs - o.sinceMs) / o.width) * o.width;
      let i = bars.length - 1;
      while (i >= 0 && (bars[i] as Bar).ms > ms) i--;
      const was = i >= 0 && (bars[i] as Bar).ms + o.width > ms ? (bars[i] as Bar) : null;
      const next: Bar = { ms: was ? was.ms : ms, all: (was?.all ?? 0) + 1, failed: (was?.failed ?? 0) + (bad ? 1 : 0), problems: (was?.problems ?? 0) + (odd ? 1 : 0) };
      if (was) bars[i] = next; else bars.splice(i + 1, 0, next);
      total++; if (bad) failed++; if (bad || odd) problems++;
    }
    over = { ...o, bars, untilMs: Math.max(o.untilMs, now()), stats: { ...o.stats, total, failed, problems } };
  }
  function onLiveRows(rows: R.Row[]): void {
    if (!alive() || !win) return;
    overLive(rows);
    if (reading) {
      const all = buffered.concat(rows);
      if (all.length > HELD_MAX) {
        // The oldest held rows are left out: they are never shown, so a gap divider stands where they were.
        let top = bufGap ? bufGap.at : 0;
        for (const r of all.slice(0, all.length - HELD_MAX)) if (typeof r.id === 'number' && r.id > top) top = r.id;
        if (bufGap) bufGap.at = top;
        else { bufGap = { k: 'd' + ++seq, at: top, div: 'gap' }; marks.push(bufGap); }
        itemsMemo = null;
      }
      buffered = all.slice(-HELD_MAX);
    } else flushRows(rows);
    emit();
  }

  function startLive(): void {
    if (!alive() || !isKit(v.source) || !win || liveOn || !P) return;
    // Before the list has answered there is no window to resume from: the wish is kept, and the stream starts once
    // the rows are in (a stream opened now would be wiped by the reset, or start from nothing).
    if (!ready) { if (loading && !err) { liveAfter = q; emit(); } return; }
    const my = q;
    liveOn = true; liveNote = null; asOf = null;
    emit();
    const ev = (n: L.LiveEvent): void => {
      if (!alive(my)) return;
      if (n === 'gap' || n === 'reset' || n === 'overflow') marks.push({ k: 'd' + ++seq, at: live ? live.dbId : (win as R.LogWindow).afterId() || 0, div: n === 'gap' ? 'gap' : n });
      if (n === 'paused' || n === 'idle' || n === 'private' || n === 'hidden') stopLive(n);
      if (n === 'private') asOf = now();
      itemsMemo = null;
      emit();
    };
    live = L.createLive({
      P, dbId: win.afterId() || 0,
      get: (path) => kget('logs', 'list', path, (qac as AbortController).signal) as Promise<{ entries?: unknown }>,
      stream: L.hubStream(api.stream),
      rows: onLiveRows,
      event: ev,
      lost: () => !alive(my),
      visible: () => (d.visible ? d.visible() : true),
      clock,
    });
    void live.start();
  }
  function stopLive(why?: Snapshot['liveNote']): void {
    const was = liveOn;
    // A stop also drops a start still waiting for the list: it is never reversed when the list answers.
    liveAfter = null;
    if (live) { live.stop(); live = null; }
    liveOn = false;
    held = false;
    liveNote = was ? why ?? null : null;
    emit();
  }

  // ── export ────────────────────────────────────────────────────────────────────
  const STOPS: Record<string, string> = { cap: 'cut', too_large: 'tooLarge', quota: 'quota', failed: 'failed', cancelled: 'cancelled', needs_update: 'update' };
  function doneLine(r: R.DoneLine): TextLine {
    if (r.line === 'not_kept') {
      const h = r.hours ?? 0, days = Math.round(h / 24);
      return { key: 'done.notKept', vars: { span: h >= 48 ? d.t('days', { count: days, n: String(days) }) : d.t('hours', { count: h, n: String(h) }) } };
    }
    if (r.line === 'incomplete') return { key: 'done.stopped', vars: { why: d.t('stop.' + (STOPS[r.stop] || 'failed')) } };
    return { key: 'done.' + ({ complete: 'complete', removed: 'removed', pruned: 'pruned' } as Record<string, string>)[r.line] };
  }

  function startExport(o: { format: X.Format; all: boolean; ips: boolean; addresses?: boolean }): void {
    if (!alive() || exporting.status === 'working') return;
    const my = q;
    if (exportAc) exportAc.abort();
    const myAc = exportAc = new AbortController();
    exporting = { status: 'working', rows: 0 };
    emit();
    const lost = (): boolean => !alive(my) || myAc.signal.aborted;
    exportRun(o, myAc.signal, my, lost).then((res) => {
      if (exportAc !== myAc) return;
      exportAc = null;
      exporting = res ? { status: 'done', lines: res, saved: true } : { status: 'idle' };
      emit();
    }, (e: unknown) => {
      if (exportAc !== myAc) return;
      exportAc = null;
      const code = (e as { code?: string } | null)?.code;
      exporting = { status: 'error', key: code === 'unfinished' ? 'lbl.export_unfinished' : code === 'too_large' ? 'ex.tooBig' : 'ex.failed' };
      emit();
    });
  }

  async function exportRun(o: { format: X.Format; all: boolean; ips: boolean; addresses?: boolean }, signal: AbortSignal, my: number, lost: () => boolean): Promise<TextLine[] | null> {
    const src = v.source, at = now(), w = X.createWriter(o.format);
    const progress = (): void => { if (alive(my) && exporting.status === 'working') { exporting = { status: 'working', rows: w.rows }; emit(); } };
    const entry = (it: DataItem): X.Entry => entryFor(it, { ips: o.ips, addresses: o.addresses === true, scriptPath: v.script, t: d.t });
    const sink = (kind: ItemKind, only?: R.Predicate) => (rows: R.Row[]): boolean => {
      const ok = rows.filter((r) => !only || R.isProblem(r, only)).every((r) => w.add(entry({ kind, k: '', row: r, t: 0 })));
      progress();
      return ok;
    };
    function keep(p: { parts: unknown[]; rows: number }, name: string, lines: TextLine[]): TextLine[] | null {
      if (lost()) return null;
      const r = api.save(name, p.parts, { maxBytes: X.LIMITS.bytes + 4096 });
      if ('refused' in r) throw { code: r.refused };
      return lines.concat({ key: 'ex.saved', vars: { name: r.name, count: p.rows, n: formatNumber(p.rows) } });
    }
    if (src === 'programs') {
      const cur = programs && programs.current;
      if (!cur) throw { code: 'failed' };
      try {
        const r = await kget('daemon', 'export', R.programPath({ id: cur.id, channel: v.chan, lines: R.LIMITS.programLines, port: v.port }), signal);
        const sum = X.programExport(String((r as { logs?: unknown } | null)?.logs || ''), { format: o.format, program: cur.name, port: v.port, channel: v.chan, nowMs: at, addresses: o.addresses === true });
        return keep(sum, sum.filename, [{ key: 'done.program' }]);
      } catch (e) {
        // Nothing was saved: the dialog says the export failed, never "done".
        if (R.problem(e).code === 'too_large') throw { code: 'too_large' };
        throw e;
      }
    }
    if (src === 'helper') {
      const r = await X.helperExport(P as R.Predicate, { format: o.format, download: api.download, signal, alive: () => !lost(), nowMs: at, addresses: o.addresses === true });
      return keep({ parts: r.parts, rows: r.rows }, r.name, [{ key: r.partial || r.gap ? 'done.partial' : 'done.complete' }]);
    }
    if (src === 'scripts') {
      // Written oldest first: a file that fills must lose the OLDEST runs, never the newest. Count how many fit, newest first.
      const probe = X.createWriter(o.format);
      let fit = 0;
      while (fit < side.length && probe.add(entry(side[fit] as DataItem))) fit++;
      side.slice(0, fit).reverse().every((x) => w.add(entry(x)));
      const part = fit < side.length || w.full || sideMore || sideCut;
      // Runs left out at the list's cap cannot be loaded by showing older rows: say so, never "everything".
      const line: TextLine = sideCut ? { key: 'done.capped', vars: { n: formatNumber(MAX_SIDE) } } : { key: part ? 'done.loaded' : 'done.complete' };
      return keep(w.finish({ partial: part }), X.filename(src, o.format, at), [line]);
    }
    // Everything is offered for the logs kit's sources and Changes only (the Export dialog); never for account activity.
    const EP = o.all && (isKit(src) || src === 'changes') ? (R.predicate({ source: 'everything', window: v.window }, at) as { P: R.Predicate }).P : (P as R.Predicate);
    const pp = R.parts(EP);
    const lines: TextLine[] = [];
    let gap = false, partial = false, bare = false;
    if (pp.parts.includes('kit')) {
      const res = await R.drainKit({ P: EP, nowMs: at, lost, sink: sink('kit', EP), get: (path) => kget('logs', 'export', path, signal) });
      gap = gap || res.gap;
      partial = partial || res.partial;
      bare = res.dataOmitted === true;
      for (const l of R.doneLines(res)) if (l.line !== 'complete') lines.push(doneLine(l));
    }
    for (const k of ['changes', 'account'] as const) {
      if (!pp.parts.includes(k) || lost()) continue;
      const res = await R.drainPages({ kind: k, P: EP, containerId: cid, lost, sink: sink(k), get: (path) => aget(k === 'changes' ? 'realm' : 'base', path, signal) });
      partial = partial || res.partial;
      if (res.stop !== 'done') lines.push({ key: 'done.stoppedIn', vars: { part: d.t('src.' + k), why: d.t('stop.' + (STOPS[res.stop] || 'failed')) } });
      if (res.newestOnly !== undefined) lines.push({ key: 'done.newestOnly', vars: { n: formatNumber(res.newestOnly) } });
    }
    if (lost()) return null;
    if (!lines.length) lines.push({ key: partial || gap ? 'done.partial' : 'done.complete' });
    if (bare) lines.push({ key: 'done.noDetails' });
    return keep(w.finish({ gap, partial }), X.filename(EP.source, o.format, at), lines);
  }

  // ── the list ───────────────────────────────────────────────────────────────────────
  function keyOf(r: R.Row): string {
    let k = tokens.get(r);
    if (!k) { k = 'k' + String(r.id); tokens.set(r, k); }
    return k;
  }

  /** Whether the list shows this row of the window: the log's own filter lets more through than Problems means. */
  const shows = (r: R.Row): boolean => !P || R.isProblem(r, P);

  /** What the pill counts: the held rows the list will show, each once (Live turned off and on again reads them again). */
  function waitingRows(): number {
    const ids = new Set<unknown>();
    for (const r of buffered) if (shows(r)) ids.add(r.id);
    return ids.size;
  }

  function buildItems(): ListItem[] {
    // The window keeps every row the log gave (its pages are read from there on); the list shows those the filter means.
    const kit: DataItem[] = win ? win.rows().filter(shows).map((r) => ({ kind: 'kit' as const, k: keyOf(r), row: r, t: typeof r.tsMs === 'number' ? r.tsMs : 0, id: r.id as number })) : [];
    const all = kit.concat(side).sort((a, b) => b.t - a.t);
    const ms = marks.slice().sort((a, b) => b.at - a.at);
    const out: ListItem[] = [];
    let m = 0;
    let day = '';
    const multiDay = new Set(all.map((it) => new Date(it.t).toDateString())).size > 1;
    // Just below the oldest kit row shown: where a loss older than every retained row is marked.
    let edge = 0;
    for (const it of all) {
      while (m < ms.length && it.kind === 'kit' && (it.row.id as number) <= (ms[m] as Mark).at) { out.push({ kind: 'div', k: (ms[m] as Mark).k, div: (ms[m] as Mark).div }); m++; }
      const dk = new Date(it.t).toDateString();
      if (multiDay && dk !== day) out.push({ kind: 'div', k: 'day' + it.t, div: 'day', t: it.t });
      day = dk;
      out.push(fresh.has(it.k) ? { ...it, fresh: true } : it);
      if (it.kind === 'kit') edge = out.length;
    }
    // A mark no retained kit row is at or below (the left-out rows were older than all of them, or the window is
    // empty) still shows, at the window's boundary: it is never dropped.
    if (m < ms.length) out.splice(edge, 0, ...ms.slice(m).map((x): ListItem => ({ kind: 'div', k: x.k, div: x.div })));
    // The list stopped at its cap: the end of the list says older entries were left out (Show older is gone).
    if (sideCut) out.push({ kind: 'div', k: 'cap', div: 'cap' });
    return out;
  }

  function build(): Snapshot {
    const key = [win && win.rows().length, win && win.afterId(), side.length, marks.length, fresh.size, held, sideCut];
    if (!itemsMemo || itemsMemo.key === null || (itemsMemo.key as unknown[]).some((x, i) => x !== key[i])) itemsMemo = { key, items: buildItems() };
    const items = itemsMemo.items;
    const ws0 = win ? win.state() : null;
    // "Older" exists only where a row, or the place an unfinished search stopped at, can anchor the read.
    const ws = ws0 && win ? { ...ws0, moreOlder: ws0.moreOlder && win.olderFrom() !== null } : null;
    const rows = items.filter(isData).length;
    const p = prefs();
    return {
      v, items, loading, waiting: loading && slowed && slowUntil === null && !err, waitUntil: loading && slowed && !err ? slowUntil : null, err, note, stats, groups, spike: spikeAt, tooBig, chgFailed, starting: loading && comesUp > 0 && !err, skippedChanges: !!(parts && parts.skipped.length),
      liveOn: liveOn || liveAfter === q, liveNote, held, asOf, newCount: waitingRows(),
      moreOlder: !!(ws && ws.moreOlder) || sideMore, moreNewer: !!(ws && ws.moreNewer), olderBusy, newerBusy,
      rows, moreRows: sideMore || !!(ws && ws.moreOlder),
      // A page of nothing but answered refusals is not "no problems" while older ones wait.
      unfinished: !!(ws && (ws.unfinished || (ws.moreOlder && !rows && !!win?.rows().length))), dataOmitted: noDetails, newestOnly,
      programs, programEnd: (programs?.current && ends.get(programs.current.id)) || null, outs, exporting, jump,
      saved: Array.isArray(p.saved) ? p.saved.map((x) => R.storable(x as Record<string, unknown>)).filter((x) => x.name) : [],
      stripClosed: p.strip === 'closed', running, over, overWaits, turns,
    };
  }

  // ── the controller ─────────────────────────────────────────────────────────────────
  return {
    api, computer,
    get: () => snap || (snap = build()),
    subscribe(fn) { fns.add(fn); return () => { fns.delete(fn); }; },
    setView(next) {
      if (dead) return;
      const n = normalizeView(next);
      if (loaded && sameView(n, v)) return;
      const switched = n.source !== v.source;
      if (switched && n.source !== 'programs') programs = null;
      if (n.source === 'programs' && n.program && n.program !== v.program) wantProg = n.program;
      v = n;
      if (switched) note = null;
      loaded = true;
      run();
    },
    // Try again after a quota stop sends a new read: the stopped bucket is let go first.
    refresh() { for (const k of ['logs', 'exec', 'daemon']) SCHED.resume(cid + '|' + k); progs = null; run(); },
    around(ms) {
      if (!alive()) return;
      v = normalizeView({ ...v, window: { around: Math.max(0, Math.round(ms)) }, source: v.source === 'programs' ? 'everything' : v.source });
      run();
    },
    older, newer,
    startLive,
    stopLive: (why) => stopLive(why),
    // The switch shows Live as wanted: on while a start waits for the list, so a press then turns it off.
    toggleLive() { if (liveOn || liveAfter === q) stopLive(); else startLive(); },
    setReading(r) {
      if (reading === r) return;
      reading = r;
      if (!r && buffered.length && win) { const b = buffered; buffered = []; bufGap = null; flushRows(b); emit(); }
    },
    jumpToNewest() {
      if (!alive()) return;
      if (held) {
        const was = liveOn;
        jump++;
        run();
        // Live restarts once the list read answers; a run that ended at once (offline, stopped, a search it refused)
        // has no read to wait for, so Live is not shown on.
        if (was && loading && !err) { liveAfter = q; emit(); }
        return;
      }
      const b = buffered;
      buffered = [];
      bufGap = null;
      if (b.length && win) flushRows(b);
      jump++;
      emit();
    },
    loadOutput,
      setStrip(closed) { const p = prefs(); if (closed) p.strip = 'closed'; else delete p.strip; savePrefs(p); emit(); },
    saveView(name) {
      const x = R.storable({ name: name.trim(), source: v.source, severity: v.severity, window: typeof v.window === 'string' ? v.window : null, program: v.program, script: v.script });
      if (!x.name) return 'name';
      const p = prefs();
      const l = (Array.isArray(p.saved) ? p.saved : []).filter((s) => s && s.name !== x.name);
      l.unshift(x);
      p.saved = l.slice(0, SAVED_MAX);
      if (!savePrefs(p)) return 'kept';
      emit();
      return true;
    },
    clearViews(names) {
      const p = prefs();
      const gone = new Set(names);
      const left = (Array.isArray(p.saved) ? p.saved : []).filter((s) => { const n = R.storable(s as Record<string, unknown>).name; return !!n && !gone.has(n); });
      if (left.length) p.saved = left;
      else delete p.saved;
      const ok = savePrefs(p);
      if (ok) emit();
      return ok;
    },
    startExport,
    cancelExport() { if (exportAc) { exportAc.abort(); exportAc = null; } exporting = { status: 'idle' }; emit(); },
    resetExport() { if (exporting.status !== 'working') { exporting = { status: 'idle' }; emit(); } },
    explainEntries: (items) => items.slice(0, 200).map((it) => entryFor(it, { ips: false, scriptPath: v.script, t: d.t })),
    dispose() {
      if (dead) return;
      dead = true;
      if (qac) qac.abort();
      if (exportAc) exportAc.abort();
      if (live) live.stop();
      timers.forEach((t) => clock.clearTimeout(t));
      win = null; side = []; fns.clear();
    },
  };
}
