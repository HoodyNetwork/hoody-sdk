// The timer and script reads start with the daemon overview. Only the overview can authorize
// asking curl and the agent for their lists. A source that fails answers its own state, never
// blocks the others. `call` and `version` are injected so the load is testable without a core session.
import { agent, type Rec, recordOrEmpty } from '@core';
import { agentLogin } from '@kit';
import { onceState, onceTimer, timerConfOf, timerFileAsk, timerSaysOf, unsureTimer, type OnceState } from '@kit/pure';
import type { Caps, RawCronEntry, RawCronRun, RawCurl, RawExec, RawHandLine, RawLoop, RawSchedules, Source, SourceState } from './logic';
import type { TimerKnown } from './timerSays';

export type Call = (name: ReadName, input?: { query?: Record<string, string | number>; params?: { user?: string; parts?: readonly string[]; timer?: string } }) => Promise<unknown>;
export type ReadName = 'overview' | 'health' | 'info' | 'entries' | 'userEntries' | 'runs' | 'execList' | 'curlList' | 'curlSaved' | 'loops' | 'once' | 'timer' | 'conf';

const PAGE = 200;
const USERS = ['user', 'root'] as const;
const RE_USER = /^[A-Za-z0-9_.][A-Za-z0-9_.-]{0,31}$/;
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const arr = (v: unknown): Rec[] => (Array.isArray(v) ? (v as Rec[]) : []);
/** A count the kit gives: a whole number, zero or more. */
const count = (v: unknown): boolean => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const status = (e: unknown): number | null => (typeof recordOrEmpty(e).status === 'number' ? (recordOrEmpty(e).status as number) : null);
const priv = (e: unknown): boolean => recordOrEmpty(e).kind === 'forbidden' || status(e) === 403 || status(e) === 401;
// Core's ways of saying an answer belongs to a context that is gone: stale or not sent, aborted, or superseded (a
// 401 for an account session that ended, with or without kind 'stale'). None of them is the computer's answer.
const stale = (e: unknown): boolean => {
  const r = recordOrEmpty(e);
  return r.stale === true || r.kind === 'stale' || r.notSent === true || r.kind === 'aborted' || r.superseded === true;
};
/** A stale, aborted or superseded call ends the whole load: its answer must not show. */
function soft<T>(fallback: T) {
  return (e: unknown): T => {
    if (stale(e)) throw e;
    return fallback;
  };
}
const flags = (list: unknown, words: string): Record<string, boolean> => {
  const l = Array.isArray(list) ? list : [];
  return Object.fromEntries(words.split(' ').map((w) => [w, l.includes(w)]));
};
const empty = <T>(state: SourceState, complete = false): Source<T> => ({ state, complete, items: [] });

interface Prog { name?: unknown; status?: unknown; states_known?: unknown }
type ProgState = 'running' | 'stopped' | 'absent' | 'unknown' | null;
function progState(programs: Prog[] | null, name: string): ProgState {
  if (!programs) return null;
  const p = programs.find((x) => x.name === name);
  if (!p) return 'absent';
  return p.status === 'running' ? 'running' : p.states_known === true && p.status !== 'starting' ? 'stopped' : 'unknown';
}

/** `info`: the cron kit's info read, sent at most once per load (loadSchedules shares it for the computer's UTC offset). */
async function cronSource(call: Call, health: Promise<unknown>, info: Promise<unknown>, once: (items: RawCronEntry[]) => Promise<void>): Promise<Source<RawCronEntry> & { hand: RawHandLine[]; caps: Caps }> {
  const out = { ...empty<RawCronEntry>('ok'), hand: [] as RawHandLine[], caps: {} as Caps };
  try {
    await health;
  } catch (e) {
    if (stale(e)) throw e;
    return { ...out, state: priv(e) ? 'private' : status(e) === 404 ? 'old' : 'down' };
  }
  const infoRec = recordOrEmpty(await info);
  const feat = flags(infoRec.features, 'entries_all next_runs history_persisted run_now entry_revision describe raw_parse');
  const caps: Caps = { runs: false, run_now: feat.run_now };
  const runsP = call('runs', { query: { limit: PAGE } }).then(
    (r) => {
      caps.runs = true;
      return arr(recordOrEmpty(r).runs);
    },
    (e) => {
      if (stale(e)) throw e;
      return [] as Rec[];
    },
  );
  const managed: Rec[] = [];
  const jobs: Rec[] = [];
  let hidden = 0;
  let unreadable = 0;
  let full = feat.entries_all === true;
  // Every managed id read so far: offset pages are separate reads, and one that repeats an entry left another out.
  const ids = new Set<string>();
  const take = (l: Rec, user: string | null) => {
    for (const e of arr(l.entries)) {
      const u = typeof e.user === 'string' ? e.user : user;
      const c = { ...e, user: u };
      if (!u || !RE_USER.test(u)) hidden++;
      else if ((e.type === 'managed' || (e.type == null && e.id)) && typeof e.id === 'string' && RE_UUID.test(e.id)) {
        if (ids.has(e.id)) {
          full = false;
          continue;
        }
        ids.add(e.id);
        managed.push(c);
      }
      else if (feat.raw_parse && !e.id && typeof e.schedule === 'string' && typeof e.command === 'string') jobs.push(c);
      else hidden++;
    }
  };
  const pages = async (name: 'entries' | 'userEntries', user: string | null): Promise<void> => {
    // The entries the pages actually held: the list is complete only when they add up to the total the kit names.
    let seen = 0;
    let first: number | null = null;
    // What each page held (its rows' user, id and line), for the second read of the earlier pages below.
    const sigs: string[] = [];
    const read = async (n: number) => recordOrEmpty(await call(name, { query: { page: n, limit: PAGE }, ...(user ? { params: { user } } : {}) }));
    for (let n = 1; n <= 10; n++) {
      const l = await read(n);
      take(l, user);
      hidden += Number(l.job_lines) || 0;
      unreadable += arr(l.unreadable_users).length;
      // A page without its list or its total says nothing of the rest: what it held shows, the list is not complete
      // (a missing total read as 0 once ended the paging as complete, and an absent entry then read as deleted).
      if (!Array.isArray(l.entries) || !count(l.total)) {
        full = false;
        return;
      }
      seen += (l.entries as unknown[]).length;
      sigs.push(pageSig(l.entries as unknown[]));
      const total = l.total as number;
      // A total that moved between pages: the list changed while it was read, so the pages are not one list.
      first ??= total;
      if (total !== first) {
        full = false;
        return;
      }
      // A page that holds nothing while the total says more remain, or pages that do not add up to the total, contradict
      // it: the list is not complete (an entry missing from it proves nothing).
      if (seen > total || ((l.entries as unknown[]).length === 0 && seen < total)) {
        full = false;
        return;
      }
      if (n * PAGE >= total) {
        if (seen !== total) full = false;
        // Pages are separate reads: an add and a delete between two of them can shift a later entry onto a page already
        // read, with the total and the ids still agreeing. Such a shift changes that earlier page, so every earlier page
        // is read again and must hold the same rows under the same total, or the list is not complete.
        else for (let k = 1; k < n; k++) {
          const again = await read(k);
          if (!Array.isArray(again.entries) || again.total !== total || pageSig(again.entries as unknown[]) !== sigs[k - 1]) {
            full = false;
            return;
          }
        }
        return;
      }
    }
    full = false;
  };
  const entriesP = feat.entries_all ? pages('entries', null) : Promise.all(USERS.map((u) => pages('userEntries', u).catch(soft(undefined))));
  // Both reads run at once and both outcomes are awaited, so neither rejection is left unhandled. runsP rejects only
  // when stale; a stale answer from either read ends the load before an entries failure can say "down".
  const [ent, run] = await Promise.allSettled([entriesP, runsP]);
  if (run.status === 'rejected') throw run.reason;
  if (ent.status === 'rejected') {
    if (stale(ent.reason)) throw ent.reason;
    return { ...out, state: 'down' };
  }
  const runs = run.value;
  const lastOf = (e: Rec): RawCronRun | null => {
    const mine = runs.filter((r) => r.entry_id === e.id && r.user === e.user);
    return (mine[0] as unknown as RawCronRun | undefined) ?? null;
  };
  const items = managed.map((e) => ({ ...e, last_run: lastOf(e) ?? (e.last_run as RawCronRun | null | undefined) ?? null })) as unknown as RawCronEntry[];
  await once(items);
  const hand = jobs.map((j, i) => ({ user: String(j.user), line: Number(j.line) || i + 1, schedule: String(j.schedule), schedule_human: typeof j.schedule_human === 'string' ? j.schedule_human : undefined, command: String(j.command) }));
  return { state: 'ok', complete: full && !hidden && !unreadable, items, hand, caps };
}

/** How many timers' files are asked for at the same time. */
const ONCE_AT_A_TIME = 4;
/** How long the list waits for them, in ms. What answers later settles in its row. */
const ONCE_WAIT_MS = 1000;
/** What the one-time timers' files said last, by timer: null is a file that could not be read or says nothing the page can use. */
export type OnceKnown = Map<string, OnceState | null>;

/** How each one-time timer whose time has come stands, from the file its script keeps in the timer's folder. Before its time there is
 *  nothing to read, and one that is over is not read again. Its time has also come when its entry ran after it: the reader's clock may be
 *  slow. Until a file answers, its row says what it said last. A file that cannot be read leaves the entry without a word about its end;
 *  it never fails the list, nor keeps the others from being read. A files program that gives no answer is not asked for the rest.
 *  `got`: after each answer. */
async function onceStates(call: Call, items: RawCronEntry[], now: number, known: OnceKnown, got: () => void): Promise<void> {
  const come = (e: RawCronEntry, at: number): boolean => at <= now || Date.parse(e.last_run?.finished_at ?? '') >= at;
  const due = items.flatMap((e) => { const o = onceTimer(e); return o && come(e, o.due) ? [{ e, o, key: `${o.due} ${o.dir}` }] : []; });
  for (const { e, key } of due) if (known.has(key)) e.once = known.get(key)!;
  const open = due.filter(({ e }) => (e.once?.k ?? 'waiting') === 'waiting').values();
  let silent = false;
  const some = async (): Promise<void> => {
    for (const { e, o, key } of open) {
      const file = silent ? null : await call('once', { params: { parts: [...o.dir.slice(1).split('/'), 'once.json'] } }).catch((x: unknown) => {
        const none = soft(null)(x);
        // No answer at all, or one that says the program is down. Any other is about this one file.
        const code = status(x) ?? 0;
        silent ||= code === 0 || code >= 500;
        return none;
      });
      e.once = onceState(file, o.due);
      known.set(key, e.once);
      got();
    }
  };
  await Promise.all(Array.from({ length: ONCE_AT_A_TIME }, some));
}

/** The most such timers one reading of the list asks about, those that come first; the next reading goes on with the rest. */
const TIMERS_A_LOAD = 40;

/** How long an answer about such a timer is kept: its days can change without a change of its entry. */
const TIMER_KEPT_MS = 5 * 60_000;

/** What is true of each timer whose line can name more times than it has (kit/repeatTimer.ts), asked only for those. One whose next run is still
 *  to come, and whose entry neither changed nor ran since, is asked for again only after a while. An agent that does not run, has no such
 *  route (`can`) or gives no answer leaves it to the timer's own file. No answer fails the list, and a program that gives none at all is not
 *  asked for the rest. */
async function timerStates(call: Call, items: RawCronEntry[], now: number, known: TimerKnown, can: () => Promise<boolean>, got: () => void): Promise<void> {
  const mine = items.flatMap((e) => { const timer = unsureTimer(e); return timer ? [{ e, ...timer, sig: `${e.revision ?? ''} ${e.schedule} ${e.last_run?.run_id ?? ''} ${e.last_run?.status ?? ''}` }] : []; });
  if (mine.length === 0) return;
  /** What is known of it as its entry stands now, unless its next run has passed. */
  const still = (id: string, sig: string) => { const was = known.get(id); return was?.sig === sig && was.says && (was.says.next ?? Infinity) > now ? was : undefined; };
  for (const { e, id, sig } of mine) e.timer = still(id, sig)?.says ?? null;
  const asks = await can();
  const first = (e: RawCronEntry): number => Date.parse(e.next_runs?.[0] ?? '') || Infinity;
  const open = mine.filter(({ id, sig }) => {
    const was = still(id, sig);
    return !was || now - was.at >= TIMER_KEPT_MS || (was.file && asks);
  }).sort((a, b) => (known.get(a.id)?.at ?? 0) - (known.get(b.id)?.at ?? 0) || first(a.e) - first(b.e) || 0).slice(0, TIMERS_A_LOAD).values();
  const silent = { timer: !asks, conf: false };
  const ask = (name: 'timer' | 'conf', input: Parameters<Call>[1]): Promise<unknown> => (silent[name] ? Promise.resolve(null) : call(name, input).catch((x: unknown) => {
    const none = soft(null)(x);
    const code = status(x) ?? 0;
    silent[name] ||= code === 0 || code >= 500;
    return none;
  }));
  const some = async (): Promise<void> => {
    for (const { e, id, dir, sig } of open) {
      let says = timerSaysOf(await ask('timer', { params: { timer: id } }), id);
      const file = says === null;
      if (file) says = timerConfOf(await ask('conf', timerFileAsk(dir)));
      e.timer = says;
      known.set(id, { sig, at: now, says, ...(file ? { file: true as const } : {}) });
      got();
    }
  };
  await Promise.all(Array.from({ length: ONCE_AT_A_TIME }, some));
}

/** Waits for `work`, `ms` at the longest. A failure after that is the caller's no more. */
function atMost(work: Promise<void>, ms: number): Promise<void> {
  return new Promise((done, fail) => {
    const t = setTimeout(done, ms);
    work.then(done, fail).finally(() => clearTimeout(t));
  });
}

/** A page's rows as the walk compares them: each row's user, id and line, in order. */
function pageSig(rows: unknown[]): string {
  return JSON.stringify(rows.map((r) => {
    const e = recordOrEmpty(r);
    return [e.user ?? null, e.id ?? null, e.line ?? null];
  }));
}

async function execSource(call: Call): Promise<Source<RawExec>> {
  try {
    const l = recordOrEmpty(await call('execList'));
    // An answer without its list is not an empty list: it proves nothing (a delete or pause is never proven by it).
    if (!Array.isArray(l.schedules)) return empty('failed');
    // A row without its script path cannot be named: it is left out and the list is not complete.
    const items = arr(l.schedules).filter((x) => typeof x.scriptRel === 'string' && x.scriptRel !== '');
    return { state: 'ok', complete: items.length === l.schedules.length, items: items as unknown as RawExec[] };
  } catch (e) {
    if (stale(e)) throw e;
    return empty(priv(e) ? 'private' : status(e) === 503 ? 'off' : status(e) === 404 ? 'old' : 'failed', status(e) === 503);
  }
}

/** How many web requests are saved in a Curl that stands still, from its own folder (a file per schedule): 0 when it was
 *  never used (it makes the folder at its first start), null when the folder could not be read. */
async function curlSaved(call: Call): Promise<number | null> {
  try {
    const l = recordOrEmpty(await call('curlSaved'));
    if (!Array.isArray(l.entries)) return null;
    return arr(l.entries).filter((x) => typeof x.name === 'string' && x.name.endsWith('.json') && RE_UUID.test(x.name.slice(0, -5))).length;
  } catch (e) {
    if (stale(e)) throw e;
    return status(e) === 404 ? 0 : null;
  }
}

async function curlSource(call: Call, st: ProgState): Promise<Source<RawCurl>> {
  if (st === 'absent') return empty('absent', true);
  if (st === 'stopped') {
    // It starts by itself on its first use, so standing still is no fault: only saved schedules are missing here.
    const saved = await curlSaved(call);
    return saved ? { ...empty('stopped'), saved } : empty('stopped', saved === 0);
  }
  if (st !== 'running') return empty('not_checked');
  try {
    const l = recordOrEmpty(await call('curlList'));
    if (!Array.isArray(l.items)) return empty('failed');
    // A job without a readable id is left out, and then the list is not complete: an absent job proves nothing.
    const items = arr(l.items).filter((j) => typeof j.id === 'string' && RE_UUID.test(j.id));
    return { state: 'ok', complete: items.length === l.items.length, items: items as unknown as RawCurl[] };
  } catch (e) {
    if (stale(e)) throw e;
    return empty(priv(e) ? 'private' : status(e) === 404 ? 'off' : 'failed', status(e) === 404);
  }
}

async function loopSource(call: Call, version: () => Promise<{ supported: readonly string[] }>, st: ProgState, now: () => number): Promise<RawSchedules['loop']> {
  const caps: Caps = {};
  if (st === 'stopped' || st === 'absent') return { ...empty('stopped', true), caps };
  if (st !== 'running') return { ...empty('not_checked'), caps };
  try {
    const v = await version().catch(soft(null));
    Object.assign(caps, flags(v?.supported, 'loop_receipts loop_list_titles'));
    // Core's one loop-listing reader (agent.loopListOf, the AI tab's too). A loop is named by its session and its id: a
    // row without either is left out and the list is not complete, nor is one with no total (the agent always sends
    // meta.total), whose total disagrees with its rows or that is one page of more, so an absent key proves nothing.
    const l = agent.loopListOf(await call('loops'));
    const at = now();
    if (!l) return { ...empty('failed'), caps };
    return { state: 'ok', complete: l.whole, items: l.rows as unknown as RawLoop[], caps, at };
  } catch (e) {
    if (stale(e)) throw e;
    const login = agentLogin(e);
    return { ...empty(login === 'signedOut' ? 'signed_out' : login === 'unsure' ? 'sign_in_unsure' : priv(e) ? 'private' : 'failed'), caps };
  }
}

/** Reads every source of the selected computer. `utcOffset` comes from the cron kit's info when it names one. `once.known`: what the one-time
 *  timers' files said, kept from read to read; `once.timers`: the same for what the agent says of the repeating ones; `once.late`: the list
 *  again, each time one of them answered after the list was given. */
export async function loadSchedules(call: Call, askVersion: () => Promise<{ supported: readonly string[] }>, now: () => number = Date.now, once: { known?: OnceKnown; timers?: TimerKnown; late?: (raw: RawSchedules) => void } = {}): Promise<RawSchedules> {
  let asked: ReturnType<typeof askVersion> | undefined;
  const version = (): ReturnType<typeof askVersion> => (asked ??= askVersion());
  const overview = call('overview').then((answer) => {
    const programs = recordOrEmpty(answer).programs;
    return Array.isArray(programs) ? programs as Prog[] : null;
  }, soft(null));
  const health = call('health');
  // The offset belongs to the computer even when health rules out the timer list.
  const info = call('info').catch(soft(null));
  // The time once per load: a timer that falls due while it runs is still to come in all of it, never due with its file not asked for.
  const at = now();
  let given: RawSchedules | null = null;
  const got = (): void => { if (given) once.late?.({ ...given, cron: { ...given.cron, items: given.cron.items.map((e) => ({ ...e })) } }); };
  const looks = async (): Promise<boolean> => progState(await overview, 'hoody-agent') === 'running' && ((await version().catch(soft(null)))?.supported.includes('timer_look') ?? false);
  const [cron, exec, curl, loop, programs, details] = await Promise.all([
    cronSource(call, health, info, (items) => atMost(Promise.all([
      onceStates(call, items, at, once.known ?? new Map(), got), timerStates(call, items, at, once.timers ?? new Map(), looks, got),
    ]).then(() => undefined), ONCE_WAIT_MS)),
    execSource(call),
    overview.then((programs) => curlSource(call, progState(programs, 'hoody-curl'))),
    overview.then((programs) => loopSource(call, version, progState(programs, 'hoody-agent'), now)),
    overview,
    info,
  ]);
  const running = (programs ?? []).filter((p) => p.status === 'running').length;
  const off = recordOrEmpty(details).utc_offset_seconds;
  given = { now: at, utcOffset: typeof off === 'number' ? off : null, cron, exec, curl, loop, programsRunning: running };
  return given;
}
