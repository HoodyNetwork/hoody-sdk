// How many programs, schedules and terminals a computer has, for the rows under it in the left menu and the tabs of its page. Small
// answers only: asked for every five minutes while they stand there, and at once after a change (countsAgain.ts), never because the page
// changes. What is not known is undefined, never 0.
import { useEffect, useRef, useState } from 'react';
import { agent, classifyRuntime, computersPage, coreSource, hostEnv, queryClient, subjectOf, targetOf, type Route, type Subject } from '@core';
import { computerReadOf } from './countsAgain';
import { usePrograms, useProgramsKnown } from './data';
import { routes } from './routes';
import type { Program } from './types';

type Who = Parameters<typeof subjectOf>[0];
type Raw = Record<string, unknown> | undefined;
const obj = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined);
const lengthOf = (v: unknown): number | undefined => (Array.isArray(v) ? v.length : undefined);
const whole = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : undefined);
const KEEP_MS = 5 * 60_000;
/** The file of one saved web request, as pages/schedules/live.ts counts them. */
const SAVED = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.json$/;

const count = (route: Route, of: (raw: unknown) => number | undefined, query?: Record<string, number>) => ({
  route,
  input: (p: Subject) => (p.id && p.project && p.server ? { target: targetOf(p), ...(query ? { query } : {}) } : {}),
  // An answer without its list or its total says nothing: null, which no reader takes for a number.
  select: (raw: unknown, p: { id: string }): Record<string, number | null> => ({ [p.id]: of(raw) ?? null }),
  staleTime: KEEP_MS,
  refetchMs: KEEP_MS,
});
// The answers are kept as read here, so these names are this file's own: a name shared with another reader of the page must keep the same
// thing as that one does (`runtime`, kept as data.ts and parts/inside/overview/reads.ts keep it).
const source = coreSource('computers', {
  reads: {
    timersTotal: count(routes.cronEntries, (raw) => whole(obj(raw)?.total ?? obj(obj(raw)?.data)?.total), { page: 1, limit: 1 }),
    scriptTimers: count(routes.scriptTimers, (raw) => lengthOf(obj(raw)?.schedules)),
    webTimers: count(routes.webTimers, (raw) => lengthOf(obj(raw)?.items)),
    webSaved: count(routes.webSaved, (raw) => {
      const list = obj(raw)?.entries;
      return Array.isArray(list) ? list.filter((x) => SAVED.test(String(obj(x)?.name))).length : undefined;
    }),
    chatLoops: count(routes.chatLoops, (raw) => { const list = agent.loopListOf(raw); return list?.whole ? list.rows.length : undefined; }),
    runtime: {
      route: routes.runtime,
      input: (p: { id: string }) => ({ params: { id: p.id }, query: { runtime: true } }),
      select: (raw: unknown, p: { id: string }) => ({ [p.id]: obj(obj(obj(raw)?.data)?.runtime_info) ?? {} }),
    },
  },
});

/** null: it did not answer, or said nothing; undefined: still being read. */
function useCount(key: 'timersTotal' | 'scriptTimers' | 'webTimers' | 'webSaved' | 'chatLoops', c: Who, on: boolean): number | null | undefined {
  const p = subjectOf(c);
  const q = source.useQuery<Record<string, number | null>, Subject>(key, p, { enabled: on && !!p.id && !!p.project && !!p.server });
  // No folder: the web request program was never used, it makes it at its first start.
  if (q.isError) return key === 'webSaved' && q.error.status === 404 ? 0 : null;
  return q.data?.[p.id];
}

/** Made without the Hoody Kit: nothing there can answer, so nothing is asked. By the list of computers as last read. */
const useKitless = (id: string): boolean =>
  computersPage.use(undefined, { enabled: false }).data?.rows.some((r) => r.id === id && obj(r)?.hoody_kit === false) ?? false;

/** Which programs there are and how each stands, from an answer as it came; undefined for one without the list. */
const standsIn = (raw: unknown): string | undefined => {
  const list = obj(raw)?.programs;
  return Array.isArray(list) ? list.map((p) => `${String(obj(p)?.id)} ${String(obj(p)?.status)}`).join('|') : undefined;
};

/** The programs of a computer for counting: what is known already, asked for only where that is missing or older than five minutes, and
 *  at once after a change of them: by this page or the schedules (its read is marked old), or seen by Programs & addresses, which
 *  has a read of its own. */
export function useProgramsCounted(c: Who): readonly Program[] | undefined {
  const known = useProgramsKnown(c);
  const [ask] = useState(() => !known.data || Date.now() - known.at > KEEP_MS);
  const { id, project, server } = subjectOf(c);
  const kitless = useKitless(id);
  const { refetch } = usePrograms(c, ask && !kitless);
  const can = !kitless && !!id && !!project && !!server;
  const now = useRef(refetch);
  now.current = refetch;
  const { at } = known;
  useEffect(() => {
    if (!can) return undefined;
    const again = () => { if (hostEnv().visible()) void now.current({ cancelRefetch: false }); };
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Five minutes after the last answer, whoever asked for it; then every five minutes, for one that does not answer. A read that is
    // switched off has no refresh of its own to leave this to.
    const next = (ms: number) => { timer = setTimeout(() => { again(); next(KEEP_MS); }, ms); };
    next(at ? Math.max(0, at + KEEP_MS - Date.now()) : KEEP_MS);
    return () => clearTimeout(timer);
  }, [can, id, at]);
  useEffect(() => {
    if (!can) return undefined;
    let stood: string | undefined;
    return queryClient.getQueryCache().subscribe((e) => {
      if (e.type !== 'updated') return;
      const key = e.query.queryKey;
      // A moment later: who marked it old may ask again itself right after, and would start this one over. So it joins that one.
      if (e.action.type === 'invalidate' && computerReadOf(key, id) === 'programs') queueMicrotask(() => void now.current({ cancelRefetch: false }));
      if (e.action.type !== 'success' || key[4] !== routes.programsOverview.id || key[6] !== id) return;
      const stand = standsIn(e.query.state.data);
      // Its first answer counts as a change too: what it said before is not known here.
      if (stand !== undefined && stand !== stood) void now.current({ cancelRefetch: false });
      stood = stand ?? stood;
    });
  }, [can, id]);
  return known.data;
}
export interface Counted { n: number; atLeast: boolean }
/** The programs of the person that run, as Programs & addresses lists them: those of the computer's list, and what listens beside them
 *  (started in a terminal, a database). `atLeast`: which ports listen has not been read, so there may be more. */
export function ownRunning(all: readonly Program[], { data: runtime, reading }: RuntimeKnown): Counted | undefined {
  if (!runtime && reading) return undefined;
  const inList = all.filter((p) => !p.system && p.state === 'running').length;
  const at = runtime && classifyRuntime(runtime as never);
  // A computer that runs always has ports of Hoody's own: an answer that names none did not carry the list.
  if (!at || at.yours.length + at.system.length === 0) return inList ? { n: inList, atLeast: true } : undefined;
  const claimed = new Set(all.flatMap((p) => p.ports));
  const beside = new Set(at.yours.filter((l) => !l.kit && !claimed.has(l.port)).map((l) => l.port));
  return { n: inList + beside.size, atLeast: false };
}

/** Whether a program of the Hoody Kit can be asked without starting it: 'off' has nothing at work, 'unknown' says nothing. */
type Stand = 'runs' | 'off' | 'unknown';
function standOf(all: readonly Program[] | undefined, name: string): Stand {
  if (!all) return 'unknown';
  const at = all.find((p) => p.system && p.name === name)?.state;
  return at === 'running' ? 'runs' : at === 'unknown' || at === 'starting' ? 'unknown' : 'off';
}

/** Every schedule the Schedules page lists, of all four kinds. A kind whose program stands still has nothing at work and is not asked,
 *  so that counting starts nothing. Web requests can be saved in theirs all the same: the Schedules page says so without listing them,
 *  and here they make the number "at least" (as they do where nobody can look, since the files program stands still too).
 *  `atLeast` also where a kind did not answer (the agent there is signed out). */
export function useScheduleCount(c: Who, programs: readonly Program[] | undefined): Counted | undefined {
  const exec = standOf(programs, 'hoody-exec');
  const curl = standOf(programs, 'hoody-curl');
  const chat = standOf(programs, 'hoody-agent');
  const timers = useCount('timersTotal', c, programs !== undefined);
  const scripts = useCount('scriptTimers', c, exec === 'runs');
  const web = useCount('webTimers', c, curl === 'runs');
  const loops = useCount('chatLoops', c, chat === 'runs');
  const waits = curl === 'off' && !!programs?.some((p) => p.system && p.name === 'hoody-curl');
  const files = standOf(programs, 'hoody-files') === 'runs';
  const saved = useCount('webSaved', c, waits && files);
  const of = (stand: Stand, n: number | null | undefined) => (stand === 'runs' ? n : stand === 'off' ? 0 : null);
  const webAll = !waits ? of(curl, web) : !files ? null : saved ? null : saved;
  const all = [timers, of(exec, scripts), webAll, of(chat, loops)];
  // One number when all have answered, never one that grows while they come in.
  if (!programs || all.includes(undefined)) return undefined;
  const known = all.filter((n) => typeof n === 'number');
  const atLeast = known.length < all.length;
  const n = known.reduce((sum, x) => sum + x, 0);
  // None found and not everything looked at: that is not known, never "none".
  return atLeast && n === 0 ? undefined : { n, atLeast };
}

/** `reading`: the page is asking right now. */
export interface RuntimeKnown { data: Record<string, unknown> | undefined; reading: boolean }
/** What listens and which terminals are open, from the last answer the computer's page had; asks nothing. */
export function useRuntimeKnown(id: string): RuntimeKnown {
  const q = source.useQuery<Record<string, Record<string, unknown>>, { id: string }>('runtime', { id }, { enabled: false });
  return { data: q.isError ? undefined : q.data?.[id], reading: q.isFetching };
}
export const terminalsOf = (runtime: Record<string, unknown> | undefined): number | undefined => lengthOf(runtime?.terminals);
