// The Tunnels page's data, on core (defineQuery): live in the Hub, core's fixture transport in dev, shots and tests.
//
// The gate: the daemon's program overview first. hoody-tunnel not listed → not installed;
// stopped → no kit read at all (the lazy program would start for it); running → the tunnel program's three reads,
// read again together every 15 s while the overview says running and the tab is shown. Opening the page or Refresh may
// wake a program that was stopped meanwhile: accepted (the lazy wake is intended).
//
// The rows shown are one snapshot: the first complete read, then only a refresh whose three reads all answered and
// parsed (logic nextSnapshot). The three reads are refetched together by one poll, never by three timers of their own:
// timers reset on each answer and drift apart, and a drifted refresh would mix a newer read with an older one.
import { POLL_MS, OVERVIEW_MS, overviewQ, tunnelsQ, sessionsQ, bindingsQ, healthQ } from './data.pure';
export { POLL_MS, OVERVIEW_MS, useComputer, tunnelsQ, bindingsQ, firstSeen, keepSeen } from './data.pure';
export type { Computer } from './data.pure';
import { capture, hostEnv } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { nextEpoch, nextSnapshot, readSince, type Read, type RunEpoch, type Snapshot } from './logic';

type QueryRead<T> = { data: T | undefined; isSuccess: boolean; isFetching: boolean; dataUpdatedAt: number };
const readOf = <T,>(q: QueryRead<T>): Read<T> => ({
  data: q.data,
  ok: q.isSuccess,
  fetching: q.isFetching,
  at: q.dataUpdatedAt,
});

/** The gate, the live reads and the snapshot shown. `on`: a running computer is shown; `computer`: its id. */
export function useTunnels(on: boolean, computer: string) {
  const overview = overviewQ.use(undefined, { enabled: on, refetchInterval: on ? OVERVIEW_MS : false });
  const running = on && overview.data === 'running';
  // No timer of their own: the poll below refetches the three together.
  const live = { enabled: running } as const;
  const tunnels = tunnelsQ.use(undefined, live);
  const sessions = sessionsQ.use(undefined, live);
  const bindings = bindingsQ.use(undefined, live);
  const health = healthQ.use(undefined, { enabled: running });

  // Which run of the program the rows belong to (logic nextEpoch): it begins when the program is seen running on this
  // computer, and again when /health names another start time (a restart between two overview polls, running all
  // along). The rows shown are read in the current one: a stop, another computer, the page coming back to one, or a
  // restart drops the snapshot, so the last run's sessions never show as current (cached answers from before are not
  // this run's).
  const begin = (): RunEpoch => ({ start: undefined, at: running ? Date.now() : 0 });
  const [run, setRun] = useState<{ computer: string; running: boolean; epoch: RunEpoch }>(() => ({ computer, running, epoch: begin() }));
  const same = run.computer === computer && run.running === running;
  if (!same) setRun({ computer, running, epoch: begin() });
  else if (running) {
    const e = nextEpoch(run.epoch, readOf(health));
    if (e !== run.epoch) setRun({ computer, running, epoch: e });
  }
  const runAt = same ? run.epoch.at : Number.POSITIVE_INFINITY;
  const epochRef = useRef(run.epoch);
  useEffect(() => {
    epochRef.current = run.epoch;
  }, [run.epoch]);
  const [kept, setKept] = useState<{ computer: string; at: number; snap: Snapshot } | null>(null);
  const prev = running && kept?.computer === computer && kept.at === runAt ? kept.snap : null;
  // When each read's latest request went out, as this view saw it start (the render that first shows it fetching; a
  // request's answer never comes before that render). Read during render, as heldRef in disconnect.ts.
  const sentAt = useRef<Record<string, { at: number; on: boolean }>>({});
  const sentOf = (name: string, q: QueryRead<unknown>): number => {
    const was = sentAt.current[name];
    if (q.isFetching && !was?.on) sentAt.current[name] = { at: Date.now(), on: true };
    else if (!q.isFetching && was?.on) sentAt.current[name] = { at: was.at, on: false };
    return sentAt.current[name]?.at ?? Number.NEGATIVE_INFINITY;
  };
  const sent = { tunnels: sentOf('tunnels', tunnels), sessions: sentOf('sessions', sessions), bindings: sentOf('bindings', bindings) };
  // After a restart an answer the old run produced can arrive after the health answer that showed it, so when it
  // arrived proves nothing: a read counts only when its request went out once the new run began.
  // A request seen starting in the very millisecond the restart was seen may have gone out before it: old.
  const fresh = <T,>(q: QueryRead<T>, at: number): Read<T> => (run.epoch.restart && at <= runAt ? { ...readOf(q), ok: false } : readSince(readOf(q), runAt));
  // The first complete read for this computer in this run (all three settled, answered, parsed and read since it began).
  const first = prev || !running ? null : nextSnapshot(null, fresh(tunnels, sent.tunnels), fresh(sessions, sent.sessions), fresh(bindings, sent.bindings));
  useEffect(() => {
    if (first) setKept({ computer, at: runAt, snap: first });
  }, [first, computer, runAt]);
  useEffect(() => {
    if (!running) setKept(null);
  }, [running, computer]);

  // One refresh generation: the three reads and /health (which run answers) together; only the newest generation
  // commits, only for the run its health answer named, and only when all three answered, parsed and were answered in
  // that run (a restart's epoch begins at the health answer that showed it, so reads that came back before it wait for
  // the next pull). Nothing when no computer is shown, or another one is, by the time it answers. A health read that
  // fails proves no restart (the epoch stays; an older program may not answer it).
  const gen = useRef(0);
  const pull = useCallback(async (again = true): Promise<void> => {
    const own = capture().target?.container.id;
    if (!own || own !== computer || !running) return;
    const g = ++gen.current;
    // When this generation's reads went out: its rows count for a run only when they were sent after it began.
    const sent = Date.now();
    const [h, t, s, b] = await Promise.all([health.refetch(), tunnels.refetch(), sessions.refetch(), bindings.refetch()]);
    if (g !== gen.current || capture().target?.container.id !== own) return;
    const e = nextEpoch(epochRef.current, readOf(h));
    // A later restart seen meanwhile (another health answer): this pull belongs to a run that is over.
    if (epochRef.current.at > e.at) return;
    // The epoch moves here at once (the render takes the same health answer to the same epoch), so the pull below
    // that reads the new run finds it already begun.
    epochRef.current = e;
    // The run began after these reads went out (a restart this health answer showed, or a run seen meanwhile): their
    // rows may be the old run's, whenever they arrived. Dropped, and the new run's rows read at once (once: a pull
    // sent after the epoch began always counts).
    // A restart stamped in the same millisecond these reads went out counts as after them: a health answer
    // can land in the tick its siblings were sent, and their rows may still be the old run's.
    if (e.restart ? e.at >= sent : e.at > sent) {
      if (again) await pull(false);
      return;
    }
    setKept((k) => {
      const p = k?.computer === own && k.at === e.at ? k.snap : null;
      const n = nextSnapshot(p, readSince(readOf(t), e.at), readSince(readOf(s), e.at), readSince(readOf(b), e.at));
      return n && n !== p ? { computer: own, at: e.at, snap: n } : k;
    });
  }, [computer, running, tunnels, sessions, bindings, health]);
  const pullRef = useRef(pull);
  useEffect(() => {
    pullRef.current = pull;
  }, [pull]);
  useEffect(() => {
    if (!running) return;
    // A run just seen (the page opened, a computer shown again, a restart): its reads at once, not a poll later.
    if (hostEnv().visible()) void pullRef.current();
    const id = setInterval(() => {
      if (!hostEnv().visible()) return;
      void pullRef.current();
    }, POLL_MS);
    return () => clearInterval(id);
  }, [running, computer]);

  // Refresh / Try again: the overview again, then the program's reads only if it still says running.
  const refresh = useCallback(async () => {
    if (!capture().target) return;
    const o = await overview.refetch();
    if (o.data !== 'running' || !capture().target) return;
    await pull();
  }, [overview, pull]);
  // A restart seen by any read (a page pull or another refetch): the new run's rows are read at once.
  const restartAt = running && same && run.epoch.restart ? run.epoch.at : null;
  useEffect(() => {
    if (restartAt !== null) void pullRef.current();
  }, [restartAt]);
  const snap = prev ?? first;
  return useMemo(() => ({ overview, tunnels, sessions, bindings, health, refresh, snap }), [overview, tunnels, sessions, bindings, health, refresh, snap]);
}
