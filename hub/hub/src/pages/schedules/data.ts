// The schedules page's data: its routes, queries and mutations, declared in one place.
// Under the fixture transport (hub:dev, hub:shots, tests) the hooks read and write through core's pageFixtures; live, they
// call the computer's own endpoints (live.ts, live-act.ts), with the same names and types.
import { api, capture, computersPage, fixtureModeActive, onBump, keepsChanges, runningTargets, type Target, type UnseenReports, hostEnv, recordOrEmpty, useCore, useCurrentComputer, version, pageFixtures, webCallRunRoute, webCallRunsRoute, type ComputerStanding } from '@core';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useShellData } from '@kit';
import type { OutcomeKind, WebCallReads } from '@kit';
import { scheduleCountsAgain } from '../computers/links';
import { loadLogMask } from '../logs/links';
import { type Call, loadSchedules, type OnceKnown } from './live';
import { type Act, needsSignIn, type NewWeb, type RawSchedules, type SchedRow, tookMs } from './logic';
import type { TimerKnown } from './timerSays';
import { askTime, liveAct, liveDismiss, liveDismissSave, liveHold, liveHoldSave, liveSave, liveSettle, liveSettleSave } from './live-act';

export { routes } from './routes';
import { routes } from './routes';

// ── The computer the page shows ──────────────────────────────────────────────────────

export interface Computer {
  name: string;
  /** 'running' | 'stopped' | ... as the platform reports it. */
  status: string;
  /** How it stands (core computerStanding) when the shell's list says; else it is read from `status`. */
  lifecycle?: ComputerStanding;
  /** IANA name of the computer's time zone when known. */
  tz?: string;
}

// Fixture build only: the ship build (__HUB_FIXTURES__ false) holds no fixture module. Every read of `source` runs under
// fixtureModeActive(), which needs __HUB_FIXTURES__; the mutation hooks are registered only in fixture MODE: a fixture
// build on a live transport (a terminal live mount, live tests) has no fixture side loaded, and asking it throws
// FIXTURES_NOT_INSTALLED. Both conditions are fixed for the life of a page (a build constant, and the transport mode, as
// useComputer below), so the hook order never changes between renders.
const source = __HUB_FIXTURES__ ? pageFixtures('schedules')! : null;
const useFxMutation = <T, V>(key: string) => (__HUB_FIXTURES__ && fixtureModeActive() ? source!.useMutation<T, V>(key) : null);

/** The id of the selected computer ('' when none): what ends every held change when it changes. */
export function useComputerKey(): string {
  const id = useCurrentComputer()?.container.id ?? '';
  const sample = useSampleComputer();
  return sample || id;
}

/** Sample data only: the sample computer a press on its row has moved to (the sample shell itself stays where it is). '' live. */
let sampleComputer = '';
const sampleListeners = new Set<() => void>();
export function showSampleComputer(id: string): boolean {
  if (!__HUB_FIXTURES__ || !fixtureModeActive()) return false;
  sampleComputer = id;
  for (const l of sampleListeners) l();
  return true;
}
const listenSample = (l: () => void) => { sampleListeners.add(l); return () => { sampleListeners.delete(l); }; };
const useSampleComputer = (): string => useSyncExternalStore(listenSample, () => sampleComputer, () => '');

/** The selected computer. `data` null: none chosen. With none chosen, `read` says whether that is known (a computer
 *  list not known never reads as none): 'loading' while the list is read, 'unknown' when the read failed, absent once
 *  the list is known. `retry` reads it again (the person's Try again); its promise settles when that read ends. */
export interface ComputerRead {
  data: Computer | null;
  read?: 'loading' | 'unknown';
  retry?: () => Promise<unknown> | void;
}

/** Fixtures: the page's own state. A pending or failed read stands for the shell's list not known, with no computer
 *  chosen, as live. */
function useComputerFixture(): ComputerRead {
  const q = source!.useQuery<Computer | null>('computer');
  const other = useSampleRead();
  if (other) return { data: { name: other.name, status: 'running' } };
  if (q.data !== undefined) return { data: q.data };
  return { data: null, read: q.isFetching || !q.error ? 'loading' : 'unknown', retry: () => q.refetch() };
}
/** Live: the shell's own list, and its read state when no computer is chosen. */
function useComputerLive(): ComputerRead {
  const target = useCurrentComputer();
  const shell = useShellData();
  const id = target ? target.container.id : null;
  const row = id === null ? undefined : shell.computers.find((c) => c.id === id);
  // Chosen but not in the shell's list (yet): no name, assumed running. The live path reads no fixture, so a live
  // transport with fixtures compiled in (a terminal live mount, tests) never names a fixture computer.
  const name = row ? row.name : '';
  const status = row && row.running === false ? 'stopped' : 'running';
  const lifecycle = row?.lifecycle;
  // The same computer, name and state give the same object on every render: the page's sign-in box keys on it, and a new
  // object each render re-ran the agent's sign-in reads on every poll and every change (AgentSignIn agentReplaceOffer).
  const data = useMemo<Computer | null>(() => (id === null ? null : { name, status, ...(lifecycle ? { lifecycle } : {}) }), [id, name, status, lifecycle]);
  if (id === null) {
    const read = shell.computersRead;
    return { data: null, ...(read ? { read } : {}), ...(read && shell.retryComputers ? { retry: shell.retryComputers } : {}) };
  }
  return { data };
}
// The transport mode is fixed for the life of a page, so the branch never changes between renders.
export function useComputer(): ComputerRead {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return fixtureModeActive() ? useComputerFixture() : useComputerLive();
}

// ── Reads ─────────────────────────────────────────────────────────────�

const READ = {
  overview: routes.overview, health: routes.health, info: routes.info, entries: routes.entries, userEntries: routes.userEntries,
  runs: routes.runs, execList: routes.execList, curlList: routes.curlList, curlSaved: routes.curlSaved, loops: routes.loops, once: routes.once, timer: routes.timer, conf: routes.conf,
} as const;

/** Every source of the selected computer, read again every 30 s while shown (live), or the page's fixtures. */
function useSchedulesLive(enabled: boolean) {
  const s = useCore();
  const target = useCurrentComputer();
  const id = target?.container.id ?? null;
  // The context the page shows now: account, realm, generation and computer (the account can change without a
  // generation bump, core/query.ts). The state carries the context it was read for, and rows of another context are never
  // returned, not even on the render before the effect below clears them.
  const key = `${s.account ?? ''}\u0001${s.realm}\u0001${s.gen}\u0001${id ?? ''}`;
  const [state, setState] = useState<{ key: string; data: RawSchedules | undefined; error: unknown; pending: boolean }>({ key, data: undefined, error: null, pending: !!id });
  // The page's read in flight, with the `load` that started it (cleared when it ends).
  const ac = useRef<{ owner: unknown; ctl: AbortController } | null>(null);
  // Each context gets its own `load` (a change of any part of the key makes a new one, and so does coming back to an
  // earlier context: A → B → A). An action that awaited across a switch still holds an older `load`:
  // its read is detached. It answers its own caller with its own computer's rows (a check proves a change against the
  // computer it was sent to), but it neither cancels the current read nor puts its rows on the page. A read that started
  // current and ends after the page moved on is checked again when it ends, so its rows stay off too. `loadNow` moves
  // only when a context is committed (a render React discards never moves it).
  const loadNow = useRef<(() => Promise<{ data?: RawSchedules }>) | null>(null);
  // The web request program's folder, read once per context while that program stands still (nothing is saved in it then),
  // so the 30 s poll does not keep the files program busy. Its list being read (it runs) forgets it, and so does a Refresh.
  const saved = useRef<{ key: string; answer: Promise<unknown> } | null>(null);
  // What the one-time timers' files said last, per context: one that is over is not read at every poll.
  // `timers`: the same for what the agent said of its repeating ones, each asked for again once its next run has passed.
  const once = useRef<{ key: string; known: OnceKnown; timers: TimerKnown }>({ key, known: new Map(), timers: new Map() });
  // The newest read of the page, with the `load` that started it, also after it gave its list: such a file can still answer.
  const newest = useRef<{ owner: unknown; ctl: AbortController } | null>(null);
  const load = useCallback(function thisLoad(): Promise<{ data?: RawSchedules }> {
    if (!target) return Promise.resolve({});
    const current = loadNow.current === thisLoad;
    if (current) newest.current?.ctl.abort();
    const ctl = new AbortController();
    if (current) newest.current = ac.current = { owner: thisLoad, ctl };
    if (current && once.current.key !== key) once.current = { key, known: new Map(), timers: new Map() };
    const known: OnceKnown = current ? once.current.known : new Map();
    const timers: TimerKnown = current ? once.current.timers : new Map();
    const late = (raw: RawSchedules): void => { if (shows()) setState({ key, data: { ...raw, computer: id ?? '' }, error: null, pending: false }); };
    const shows = () => current && loadNow.current === thisLoad && !ctl.signal.aborted;
    const ended = () => { if (ac.current?.ctl === ctl) ac.current = null; };
    const ctx = capture(target);
    const read: Call = (name, input = {}) => api(READ[name], { ...input, index: 1, ctx, signal: ctl.signal } as never);
    const call: Call = (name, input) => {
      if (name === 'curlList') saved.current = null;
      if (name !== 'curlSaved') return read(name, input);
      if (saved.current?.key === key) return saved.current.answer;
      const answer = read(name, input);
      // Kept once it is an answer (no folder, 404, is one: the program was never used), never while it can still be cancelled.
      const keep = () => { saved.current = { key, answer }; };
      answer.then(keep, (e: unknown) => { if (recordOrEmpty(e).status === 404) keep(); });
      return answer;
    };
    return loadSchedules(call, () => version(target, { ctx, signal: ctl.signal }), Date.now, { known, timers, late }).then(
      (loaded) => { ended(); const data: RawSchedules = { ...loaded, computer: id ?? '' }; if (shows()) setState({ key, data, error: null, pending: false }); return { data }; },
      (error: unknown) => { ended(); if (shows()) setState((p) => ({ key, data: p.key === key ? p.data : undefined, error, pending: false })); return {} as { data?: RawSchedules }; },
    );
  // The key's parts are the deps: a change of any starts a fresh load.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.account, s.realm, s.gen, id]);
  useLayoutEffect(() => {
    loadNow.current = load;
  }, [load]);
  useEffect(() => {
    // A computer that is not running is not read (the page shows it stopped): no first read and no poll until it runs.
    if (!enabled) return;
    // A refetch of this context made after the commit, before this effect, is its first read: it stands.
    if (ac.current?.owner !== load) {
      // A computer that runs again keeps the list it had until this read answers: a schedule being typed stays over it.
      setState((p) => ({ key, data: p.key === key ? p.data : undefined, error: null, pending: !!id }));
      void load();
    }
    // A poll never cancels this context's read still in flight (a slow load would be aborted every 30 s and never show):
    // it starts the next read only once that one ended. The person's Refresh still starts a fresh one. A hidden tab skips
    // the poll; the next one after it shows again reads.
    const t = setInterval(() => {
      if (ac.current?.owner === load || !hostEnv().visible()) return;
      void load();
    }, 30000);
    // Aborts only this context's read (the next context's refetch may already have started one) and lets it go, so a
    // setup that follows (StrictMode's replay) starts a fresh read.
    return () => {
      clearInterval(t);
      if (newest.current?.owner !== load) return;
      newest.current.ctl.abort();
      newest.current = ac.current = null;
    };
  // `key` changes exactly when `load` does.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, id, enabled]);
  const shown = state.key === key ? state : { data: undefined, error: null, pending: !!id };
  // Asked for (the person's Refresh, or after a change), not the poll: what was saved meanwhile elsewhere is read too.
  // The number in the left menu is read again with it.
  const refetch = useCallback(() => { saved.current = null; if (id) scheduleCountsAgain(id); return load(); }, [load, id]);
  return { data: shown.data, isPending: shown.pending, error: shown.data ? null : shown.error, refetch };
}
function useSchedulesFixture() {
  const q = source!.useQuery<RawSchedules>('schedules');
  const other = useSampleRead();
  return other ? { data: other.raw, isPending: false, error: null, refetch: q.refetch } : q;
}
/** `enabled`: the computer shown is running (default true). A stopped one is neither read nor polled (live). */
export function useSchedules(enabled = true): { data: RawSchedules | undefined; isPending: boolean; error: unknown; refetch: () => Promise<{ data?: RawSchedules | undefined }> } {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return fixtureModeActive() ? useSchedulesFixture() : useSchedulesLive(enabled);
}

// ── The other computers ────────────────────────────────────────────────────────────

/** The same list of another computer, in full: nothing of the page's own read changes with it. */
function readSchedulesOf(target: Target, signal: AbortSignal): Promise<RawSchedules> {
  const ctx = capture(target);
  const call: Call = (name, input = {}) => api(READ[name], { ...input, index: 1, ctx, signal } as never);
  return loadSchedules(call, () => version(target, { ctx, signal })).then((raw) => ({ ...raw, computer: target.container.id }));
}

/** One other running computer: its schedules, 'failed' when it did not answer, null while it is read. */
export interface OtherRead { id: string; name: string; color?: string; flag?: string; raw: RawSchedules | 'failed' | null }
export interface Others { list: readonly OtherRead[]; /** Reads them again. */ again: () => void; reports: UnseenReports | undefined }

interface SampleOthers { list: readonly (OtherRead & { raw: RawSchedules })[]; colours: Readonly<Record<string, string>>; reports?: UnseenReports }
/** The sample computer moved to, or undefined on the page's own (and live). */
function useSampleRead(): (OtherRead & { raw: RawSchedules }) | undefined {
  const id = useSampleComputer();
  const q = source!.useQuery<SampleOthers>('others');
  return id ? q.data?.list.find((x) => x.id === id) : undefined;
}

/** What each computer said, for a minute: moving to one of them reads no other again. */
const heard = new Map<string, { at: number; raw: RawSchedules | 'failed' }>();
const HEARD_MS = 60_000;
/** Computers asked at the same time. */
const AT_ONCE = 3;
onBump((reason) => { if (!keepsChanges(reason)) heard.clear(); });

/** Every other running computer of the shell's list, read once when the page opens and on Refresh, never on a timer. */
function useOthersLive(): Others {
  const s = useCore();
  const shell = useShellData();
  const here = useComputerKey();
  const rows = computersPage.use(undefined, { enabled: false }).data?.rows;
  const targets = useMemo(() => runningTargets(rows).filter((t) => t.container.id !== here), [rows, here]);
  const scope = `${s.account ?? ''}\u0001${s.realm}`;
  const ids = targets.map((t) => t.container.id).join(' ');
  const [, draw] = useState(0);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    const queue = targets.filter((t) => { const h = heard.get(`${scope}\u0001${t.container.id}`); return !h || Date.now() - h.at > HEARD_MS; });
    const next = async (): Promise<void> => {
      for (let t = queue.shift(); t && !ctl.signal.aborted; t = queue.shift()) {
        const id = t.container.id;
        const raw = await readSchedulesOf(t, ctl.signal).catch(() => 'failed' as const);
        if (ctl.signal.aborted) return;
        heard.set(`${scope}\u0001${id}`, { at: Date.now(), raw });
        draw((n) => n + 1);
      }
    };
    for (let i = 0; i < AT_ONCE; i++) void next();
    return () => ctl.abort();
  // The ids stand for the targets: the same computers on another render are no reason to ask again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, ids, tick]);
  const again = useCallback(() => { heard.clear(); setTick((n) => n + 1); }, []);
  return {
    list: targets.map((t) => {
      const c = shell.computers.find((x) => x.id === t.container.id);
      return { id: t.container.id, name: c?.name ?? '', ...(c?.color ? { color: c.color } : {}), ...(c?.flag ? { flag: c.flag } : {}), raw: heard.get(`${scope}\u0001${t.container.id}`)?.raw ?? null };
    }),
    again,
    reports: shell.reports,
  };
}
function useOthersFixture(): Others {
  const here = useComputerKey();
  const own = source!.useQuery<RawSchedules>('schedules');
  const q = source!.useQuery<SampleOthers>('others');
  const target = useCurrentComputer();
  const page = source!.useQuery<Computer | null>('computer');
  const all = q.data?.list ?? [];
  const home = target && own.data && page.data && here !== target.container.id ? [{ id: target.container.id, name: page.data.name, raw: own.data, flag: 'SG', ...(q.data?.colours[page.data.name] ? { color: q.data.colours[page.data.name]! } : {}) }] : [];
  return { list: [...home, ...all.filter((x) => x.id !== here)], again: () => undefined, reports: q.data?.reports };
}
export function useOthers(): Others {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return fixtureModeActive() ? useOthersFixture() : useOthersLive();
}
/** The colour and flag of the computer shown, beside its name in every row. */
export function usePlaceHere(id: string, name: string): { color?: string; flag?: string } {
  const c = useShellData().computers.find((x) => x.id === id);
  // eslint-disable-next-line react-hooks/rules-of-hooks -- fixed for the life of a page, as useComputer
  const q = __HUB_FIXTURES__ && fixtureModeActive() ? source!.useQuery<SampleOthers>('others').data : undefined;
  const sample = q?.list.find((x) => x.id === id);
  const color = c?.color ?? sample?.color ?? q?.colours[name];
  const flag = c?.flag ?? sample?.flag;
  return { ...(color ? { color } : {}), ...(flag ? { flag } : {}) };
}

/** Starts the web request program of the selected computer: its first request starts it, so its list is asked, a read that
 *  changes nothing else. True once it answered. */
export function useStartWebRequests(): () => Promise<boolean> {
  const target = useCurrentComputer();
  return useCallback(() => api(routes.curlList, { index: 1, ctx: capture(target) } as never).then(() => true, () => false), [target]);
}

export interface HistoryRun {
  id: string;
  at: number;
  result: 'ok' | 'failed' | 'running' | 'lost' | 'skipped' | 'timeout';
  exit?: number | null;
  tookMs?: number | null;
  /** The run's output, when the kit kept it. */
  output?: string;
  /** The `hoody` command of this run had no login: said in words, because a command's output is not kept. */
  needsSignIn?: boolean;
}

/** Past runs of the selected schedule, newest first. */
function useHistoryFixture(row: SchedRow) {
  // One answer per schedule; live, the row's own run list is read (useHistoryLive).
  return source!.useQuery<{ runs: HistoryRun[]; partial?: boolean }>(`history:${row.key}`);
}

const ms = (v: unknown): number => (typeof v === 'string' ? Date.parse(v) : typeof v === 'number' ? v : NaN);
const num = (v: unknown): number | null => (Number.isFinite(ms(v)) ? ms(v) : null);
const recs = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);

/** Each ambiguous row's id is new (see runIds): a counter for this page's life, never reused. */
let ambiguous = 0;
/** Per schedule (computer and row), each run key after the last read: the row id it had while it stood alone in that
 *  read, or false once it was ambiguous in a read or missing from one after it was seen (see runIds). */
const seen = new Map<string, Map<string, string | false>>();
/** Keys kept per schedule: those gone longest are forgotten first (a read holds at most a few dozen runs). */
const SEEN_MAX = 2000;
/** Each run's row id, kept across reads: the kit's own id for the run (an exec fire's runId); its time
 *  only when it has none. The table keeps the cursor and an open row by this id, so a place in the list (e0, the newest)
 *  would hand them to another run when a new one comes in first.
 *  A key two runs of one read share is ambiguous: neither run can be told from the other, so neither keeps an identity.
 *  Each such row gets an id never given before, so an open row or the cursor on it closes or resets at the next read
 *  rather than move to a run it may not be.
 *  With a `scope` (one schedule's reads), a key that stood alone in the last read keeps its id. A key that comes back
 *  alone after it was ambiguous or missing from a read is a run that may not be the one seen before: it gets a new id
 *  (the key, '?' and the counter), so the table's open rows and cursor, kept by id, never fall on it.
 *  Unique by construction: ids and times are written encoded (no ':', '@' or '?' of their own), so a run's key never meets
 *  another kind of key, an ambiguous row's or a key that came back. */
export function runIds(xs: readonly Record<string, unknown>[], own: (x: Record<string, unknown>) => unknown, at: (x: Record<string, unknown>) => unknown, prefix: string, scope?: string): string[] {
  const known = (v: unknown): v is string | number => (typeof v === 'string' && v !== '') || (typeof v === 'number' && Number.isFinite(v));
  const enc = (v: unknown): string => (known(v) ? encodeURIComponent(String(v)) : '');
  const keys = xs.map((x) => {
    const o = own(x);
    return known(o) ? `${prefix}:${enc(o)}` : `${prefix}@${enc(at(x))}`;
  });
  const count = new Map<string, number>();
  for (const k of keys) count.set(k, (count.get(k) ?? 0) + 1);
  const alone = (k: string) => (count.get(k) ?? 0) === 1;
  const was = scope === undefined ? undefined : seen.get(scope);
  const ids = keys.map((k) => {
    if (!alone(k)) return `${prefix}?${(ambiguous += 1)}`;
    const before = was?.get(k);
    if (before === undefined) return k;
    return before === false ? `${k}?${(ambiguous += 1)}` : before;
  });
  if (scope !== undefined) {
    // Gone keys first, those gone longest at the front (the order they were kept in), then this read's.
    const now = new Map<string, string | false>();
    for (const [k] of was ?? []) if (!count.has(k)) now.set(k, false);
    keys.forEach((k, i) => now.set(k, alone(k) ? ids[i]! : false));
    for (const k of now.keys()) {
      if (now.size <= SEEN_MAX) break;
      if (now.get(k) === false && !count.has(k)) now.delete(k);
    }
    seen.set(scope, now);
  }
  return ids;
}

/** One schedule's past runs from its own kit: cron runs, exec history. Loops keep only their last fire; a web request's runs
 *  are read with their answers (useWebCallReads). */
export async function readHistory(row: SchedRow, target: ReturnType<typeof useCurrentComputer>): Promise<{ runs: HistoryRun[]; partial?: boolean }> {
  const ctx = capture(target);
  const call = (route: Parameters<typeof api>[0], input: Record<string, unknown>) => api(route, { index: 1, ctx, ...input } as never);
  const r = row.ref;
  // Run ids remember this schedule's last read (runIds): one memory per computer and row.
  const scope = `${target?.container.id ?? ''}\u0001${row.key}`;
  if (row.src === 'cron' || row.src === 'timer') {
    const l = recordOrEmpty(await call(routes.runs, { query: { user: String(r.user), entry_id: String(r.entry), limit: 20 } }));
    return {
      runs: recs(l.runs).map((x) => ({
        id: String(x.run_id),
        at: ms(x.started_at),
        result: x.status === 'running' ? 'running' : x.status === 'lost' ? 'lost' : x.exit_code === 0 ? 'ok' : 'failed',
        exit: typeof x.exit_code === 'number' ? x.exit_code : null,
        tookMs: tookMs(num(x.started_at), num(x.finished_at)),
        ...(needsSignIn(row, x.exit_code) ? { needsSignIn: true } : {}),
      })),
    };
  }
  if (row.src === 'exec' && typeof r.path === 'string' && r.path) {
    const h = recordOrEmpty(await call(routes.execHistory, { query: { scriptPath: r.path, limit: 20 } }));
    const entries = recs(h.entries);
    const ids = runIds(entries, (x) => x.runId, (x) => x.ts, 'e', scope);
    return {
      runs: entries.map((x, i) => ({
        id: ids[i]!,
        at: ms(x.ts),
        result: x.status === 'ok' ? 'ok' : x.status === 'timeout' ? 'timeout' : x.status === 'disabled' || x.status === 'skipped_overload' ? 'skipped' : 'failed',
        ...(typeof x.error === 'string' && x.error ? { output: x.error.slice(0, 500) } : {}),
      })),
    };
  }
  return { runs: [], partial: true };
}

function useHistoryLive(row: SchedRow, tick = 0) {
  const target = useCurrentComputer();
  const s = useCore();
  // Each answer names the row, computer and generation it was read for: on the render after a row or computer switch the old
  // answer is not this row's, so it reads as pending, never as this row's runs (the effect clears it only after that render).
  const owner = `${s.gen}\u0001${target?.container.id ?? ''}\u0001${row.key}`;
  const [st, setSt] = useState<{ owner: string; data?: { runs: HistoryRun[]; partial?: boolean }; error: unknown; pending: boolean }>({ owner, error: null, pending: true });
  const [again, setAgain] = useState(0);
  // The list's word on the last run: a read of the list that shows a new run (Run now, a poll, Refresh) reads the history
  // again, and so does the page's Refresh (`tick`). The runs shown stay while that read is out (same row).
  const lastSeen = `${row.last.k}\u0001${row.last.at ?? ''}\u0001${row.last.n ?? ''}`;
  useEffect(() => {
    // A row that shows no history (a one-time timer's runs are no news) reads none.
    if (!row.can.history) return undefined;
    let alive = true;
    setSt((p) => (p.owner === owner && p.data ? p : { owner, error: null, pending: true }));
    readHistory(row, target).then(
      (data) => alive && setSt({ owner, data, error: null, pending: false }),
      (error: unknown) => alive && setSt({ owner, error, pending: false }),
    );
    return () => {
      alive = false;
    };
  // A row's identity is its key and its computer; the account and realm are in the core generation.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, again, lastSeen, tick]);
  if (st.owner !== owner) return { data: undefined, isPending: true, error: null, refetch: () => setAgain((n) => n + 1) };
  return { data: st.data, isPending: st.pending, error: st.error, refetch: () => setAgain((n) => n + 1) };
}

/** `tick`: the page's Refresh count; a new value reads the history again. */
export function useHistory(row: SchedRow, tick = 0): { data: { runs: HistoryRun[]; partial?: boolean } | undefined; isPending: boolean; error: unknown; refetch: () => unknown } {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return fixtureModeActive() ? useHistoryFixture(row) : useHistoryLive(row, tick);
}

// ── What a web request got back (kit/webcalls) ───────────────────────────────────────

function useWebCallReadsFixture(): WebCallReads {
  const calls = source!.useQuery<{ lists: Record<string, unknown>; jobs: Record<string, unknown> }>('calls').data;
  return useMemo(() => ({
    runs: (schedule) => (calls ? Promise.resolve(calls.lists[schedule] ?? { items: [], meta: { total: 0 }, schedule_id: schedule }) : new Promise(() => { /* the sample is still on its way */ })),
    job: (id) => (calls?.jobs[id] ? Promise.resolve(calls.jobs[id]) : Promise.reject({ status: 404, code: 'not_found' })),
    mask: loadLogMask,
  }), [calls]);
}
function useWebCallReadsLive(): WebCallReads {
  const target = useCurrentComputer();
  return useMemo(() => ({
    runs: (schedule, limit, signal) => api(webCallRunsRoute, { index: 1, ctx: capture(target), signal, query: { schedule_id: schedule, page: 1, limit } } as never),
    job: (id, signal) => api(webCallRunRoute, { index: 1, ctx: capture(target), signal, params: { id } } as never),
    mask: loadLogMask,
  }), [target]);
}
/** The runs of a web request on the computer shown, and one run with its answer. */
export function useWebCallReads(): WebCallReads {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return fixtureModeActive() ? useWebCallReadsFixture() : useWebCallReadsLive();
}

// ── Advanced: the exact text, read on request ────────────────────────────────────────

export interface Revealed {
  /** The text exactly as saved. The page masks it for display and keeps this for Copy exactly. */
  text: string;
}

/** Reads the command behind a schedule. Resolves null when it can't be read (loops and web requests keep theirs out of the list). */
export function useReveal(): (row: SchedRow) => Promise<Revealed | null> {
  const m = useFxMutation<Revealed, SchedRow>('reveal');
  const live = !fixtureModeActive();
  return async (row) => {
    try {
      if (live) {
        if (row.src !== 'cron' && row.src !== 'timer') return null;
        const e = recordOrEmpty(await api(routes.entryGet, { index: 1, ctx: capture(null), params: { user: String(row.ref.user), id: String(row.ref.entry) } } as never));
        return typeof e.command === 'string' ? { text: e.command } : null;
      }
      const res = await m!.mutateAsync(row);
      return res.outcome === 'done' && res.data ? res.data : null;
    } catch {
      return null;
    }
  };
}

// ── Preview (POST schedule/describe) ─────────────────────────────────────────────────

export interface Preview {
  /** Epoch ms of the next runs in the kit's own words. */
  next: number[];
  /** The kit refused the expression. */
  error?: string;
  /** The expression is valid and may never fire. */
  never?: boolean;
}

export function useDescribe(): (expr: string) => Promise<Preview | null> {
  const m = useFxMutation<Preview, string>('describe');
  const live = !fixtureModeActive();
  return async (expr) => {
    try {
      if (live) {
        const d = recordOrEmpty(await api(routes.describe, { index: 1, ctx: capture(null), body: { schedule: expr }, recovers: true } as never));
        if (typeof d.error === 'string') return { next: [], error: d.error };
        const next = (Array.isArray(d.next_runs) ? d.next_runs : []).map(ms).filter(Number.isFinite);
        return { next, ...(next.length === 0 ? { never: true } : {}) };
      }
      const res = await m!.mutateAsync(expr);
      return res.outcome === 'done' && res.data ? res.data : null;
    } catch {
      return null;
    }
  };
}

/** Asks the AI `model` for the time in the words of a new AI task (readTime.ts checks what comes back). null: no usable answer. */
export function useReadTime(): (model: string, words: string, now: number, zone: string, signal: AbortSignal) => Promise<string | null> {
  const m = useFxMutation<string, { model: string; words: string }>('readTime');
  return async (model, words, now, zone, signal) => {
    if (!m) return askTime(model, words, now, zone, signal);
    try {
      const res = await m.mutateAsync({ model, words });
      return res.outcome === 'done' && typeof res.data === 'string' ? res.data : null;
    } catch {
      return null;
    }
  };
}

// ── Changes (one request per press, never resent) ────────────────────────────────

export interface ActArgs {
  act: Act;
  row: SchedRow;
  /** pause: the value asked for (true = on). */
  enabled?: boolean;
}
export interface SaveArgs {
  /** The row being edited; none creates a command. */
  row: SchedRow | null;
  name: string;
  /** Empty on edit keeps the saved command. */
  command: string;
  schedule: string;
  runAs: 'user' | 'root';
  computer?: string;
  /** A new web address instead of a command. */
  web?: NewWeb;
  /** A new command that runs once: when its entry goes from the list (epoch ms). */
  expires?: number;
}
export interface ActResult {
  outcome: OutcomeKind;
  code?: string;
  /** A create that is done: the key of the row it made, when its answer named one. */
  made?: string;
  /** Pending (or READ_BACK_FIRST): the hold of the send that is held, for the settle of its proof. */
  hold?: string;
}

async function settle<V>(m: { mutateAsync: (v: V) => Promise<{ outcome: OutcomeKind; code?: string }> }, args: V): Promise<ActResult> {
  try {
    const res = await m.mutateAsync(args);
    return { outcome: res.outcome, ...(res.code ? { code: res.code } : {}) };
  } catch {
    return { outcome: 'not_sent' };
  }
}

/** Sends one action. Resolves with the change outcome; never throws. */
export function useAct(): (args: ActArgs) => Promise<ActResult> {
  const m = useFxMutation<unknown, ActArgs>('act');
  return (args) => (fixtureModeActive() ? settle(m!, args) : liveAct(args.act, args.row, args.enabled));
}

/** Creates or edits a command or a web request's time. */
export function useSave(): (args: SaveArgs) => Promise<ActResult> {
  const m = useFxMutation<unknown, SaveArgs>('save');
  return (args) => (fixtureModeActive() ? settle(m!, args) : liveSave(args));
}

/** The realm shown now, read when called (not at the last render): a loop change acts in the realm it was sent in. */
export const realmNow = (): string => capture().realm;

/** The hold of the action held now (undefined in fixture mode): taken before a proving read when the answer named none. */
export function holdAct(args: ActArgs): Promise<string | undefined> {
  return fixtureModeActive() ? Promise.resolve(undefined) : liveHold(args.act, args.row, args.enabled);
}

/** The hold of the save held now (undefined in fixture mode): taken before a proving read when the answer named none. */
export function holdSave(args: SaveArgs): Promise<string | undefined> {
  return fixtureModeActive() ? Promise.resolve(undefined) : liveHoldSave(args);
}

/** Releases core's lock on a pending action: the send `hold` names, after a fresh read proved that send (no hold: nothing). */
export function settleAct(args: ActArgs, hold: string | undefined): void {
  if (!fixtureModeActive()) void liveSettle(args.act, args.row, args.enabled, hold);
}

/** Releases core's lock on a pending save: the send `hold` names, after a fresh read proved that send (no hold: nothing). */
export function settleSave(args: SaveArgs, hold: string | undefined): void {
  if (!fixtureModeActive()) void liveSettleSave(args, hold);
}

/** The person's warned Stop tracking of a pending action: frees exactly `hold` (the send the note was shown for), never
 *  the one held now. True when it was let go; false without a hold or when core refused (the note stays). */
export function dismissAct(args: ActArgs, hold: string | undefined): Promise<boolean> {
  return fixtureModeActive() ? Promise.resolve(true) : liveDismiss(args.act, args.row, args.enabled, hold);
}

/** The person's warned allow-another-try on a pending save: frees exactly `hold`, as dismissAct does. */
export function dismissSave(args: SaveArgs, hold: string | undefined): Promise<boolean> {
  return fixtureModeActive() ? Promise.resolve(true) : liveDismissSave(args, hold);
}
