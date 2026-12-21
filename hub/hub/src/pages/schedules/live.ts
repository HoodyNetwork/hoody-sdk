// The live read of the schedules page: one load over the four sources (cron, exec, curl, agent loops),
// in this order. The daemon overview comes first; exec is read whatever it says; curl and
// the agent are read only when the overview says they run. A source that fails answers its own state, never
// blocks the others. `call` and `version` are injected so the load is testable without a core session.
import { agent, type Rec, recordOrEmpty } from '@core';
import { agentSignedOut } from '@kit';
import type { Caps, RawCronEntry, RawCronRun, RawCurl, RawExec, RawHandLine, RawLoop, RawSchedules, Source, SourceState } from './logic';

export type Call = (name: ReadName, input?: { query?: Record<string, string | number>; params?: Record<string, string> }) => Promise<unknown>;
export type ReadName = 'overview' | 'health' | 'info' | 'entries' | 'userEntries' | 'runs' | 'execList' | 'curlList' | 'loops';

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
  return r.stale === true || r.notSent === true || r.kind === 'aborted' || r.superseded === true;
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
async function cronSource(call: Call, info: () => Promise<unknown>): Promise<Source<RawCronEntry> & { hand: RawHandLine[]; caps: Caps }> {
  const out = { ...empty<RawCronEntry>('ok'), hand: [] as RawHandLine[], caps: {} as Caps };
  try {
    await call('health');
  } catch (e) {
    if (stale(e)) throw e;
    return { ...out, state: priv(e) ? 'private' : status(e) === 404 ? 'old' : 'down' };
  }
  const infoRec = recordOrEmpty(await info().catch(soft(null)));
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
  const hand = jobs.map((j, i) => ({ user: String(j.user), line: Number(j.line) || i + 1, schedule: String(j.schedule), schedule_human: typeof j.schedule_human === 'string' ? j.schedule_human : undefined, command: String(j.command) }));
  return { state: 'ok', complete: full && !hidden && !unreadable, items, hand, caps };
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

async function curlSource(call: Call, st: ProgState): Promise<Source<RawCurl>> {
  if (st === 'absent') return empty('absent', true);
  if (st !== 'running') return empty(st === 'stopped' ? 'stopped' : 'not_checked');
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

async function loopSource(call: Call, version: () => Promise<{ supported: readonly string[] }>, st: ProgState): Promise<Source<RawLoop> & { caps: Caps }> {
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
    if (!l) return { ...empty('failed'), caps };
    return { state: 'ok', complete: l.whole, items: l.rows as unknown as RawLoop[], caps };
  } catch (e) {
    if (stale(e)) throw e;
    return { ...empty(agentSignedOut(e) ? 'signed_out' : priv(e) ? 'private' : 'failed'), caps };
  }
}

/** Reads every source of the selected computer. `utcOffset` comes from the cron kit's info when it names one. */
export async function loadSchedules(call: Call, version: () => Promise<{ supported: readonly string[] }>, now: () => number = Date.now): Promise<RawSchedules> {
  let programs: Prog[] | null = null;
  let running = 0;
  try {
    const o = recordOrEmpty(await call('overview'));
    // An overview without its program list leaves every program's state unknown (never "absent": that would read a
    // web-request list as complete and empty).
    programs = Array.isArray(o.programs) ? (o.programs as Prog[]) : null;
    running = (programs ?? []).filter((p) => p.status === 'running').length;
  } catch (e) {
    if (stale(e)) throw e;
  }
  // One info read per load: the cron source's (after its health read) also gives the offset; asked here only when the cron
  // source never got that far.
  let infoRead: Promise<unknown> | null = null;
  const info = (): Promise<unknown> => (infoRead ??= call('info'));
  const [cron, exec, curl, loop] = await Promise.all([
    cronSource(call, info),
    execSource(call),
    curlSource(call, progState(programs, 'hoody-curl')),
    loopSource(call, version, progState(programs, 'hoody-agent')),
  ]);
  const off = await info().then((i) => recordOrEmpty(i).utc_offset_seconds, soft(null));
  return { now: now(), utcOffset: typeof off === 'number' ? off : null, cron, exec, curl, loop, programsRunning: running };
}
