// oneSubscription.ts: many readers of the same many reads hang on ONE subscription (source.ts useQueries `shared`).
//
// Contract:
//   - The shell shows the Bots and chats of every computer in a dozen places. With useQueries each place observes each computer by itself
//     (27 places, 400 computers: 11,000 observers, 3,200 timers), and goes over all of them again at every answer.
//   - Here the readers that ask the same (`sig`: the same reads with the same options) share one observer per read: one timer each, and
//     an answer costs one step, however many places show it. The last reader that leaves ends it.
//   - A reader that joins later asks again for what is stale, as a mounting useQueries does; a failed read is left alone (keepFailed).
//   - A reader whose reads change (a computer more or less) moves on: what is on its way goes on, and a read that is polled anyway is asked
//     at once only when its poll is due, so one computer that starts does not ask all others.
//   - Few reads are told at once. Of more than FEW the answers are told together, HOLD_MS apart at most: the first at once.
//   - An answer that says what the last one said draws nothing: only its time is new, and every computer is asked again and again. A
//     reader that goes by the time of its answers names what it takes from them (`heeds`) and is told when that changes.
//   - A result is as of its last answer: `isFetching` and `fetchStatus` are not followed (who shows "loading again" uses useQueries alone).
import { useCallback, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import {
  QueriesObserver, notifyManager, useQueryClient, type Query, type QueryClient, type QueryObserverOptions, type QueryObserverResult,
} from '@tanstack/react-query';

export const FEW = 16;
export const HOLD_MS = 250;
const FOLLOWED = ['data', 'dataUpdatedAt', 'error', 'errorUpdatedAt', 'errorUpdateCount', 'status'] as const;
/** A subscription made by a drawing that React threw away is dropped after this. */
const UNUSED_MS = 10_000;

export type Rows = readonly QueryObserverResult[];
interface Shared {
  observer: QueriesObserver;
  /** Each reader, and whether an answer that says the same as the last one still says something new to it. */
  readers: Map<() => void, () => boolean>;
  rows: Rows; made: number; gone: boolean;
  /** Its first reader comes from another set of reads: `polled` reads are not asked again now. */
  moving: boolean;
  /** It was subscribed before and all its readers left; they can come back to it. */
  rested: boolean;
  /** Set while it is subscribed. */
  end: (() => void) | null;
}

const NONE: Rows = [];
const nothing = () => undefined;
const byClient = new WeakMap<QueryClient, Map<string, Shared>>();

/** When each read was answered, for a reader to whom every answer counts. */
export const answerTimes = (rows: Rows): string => rows.map((r) => r.dataUpdatedAt).join();

/** What a failure says. Each one is a new object with a trace id of its own. */
const failureOf = (e: unknown): string => (e instanceof Error ? JSON.stringify([e.name, e.message, { ...e, traceId: null }]) : JSON.stringify(e) ?? '');
const sameFailure = (a: unknown, b: unknown): boolean => a === b || (!!a && !!b && failureOf(a) === failureOf(b));
/** Everything but the times, and how often a read failed beyond the first time. */
const sameSaid = (a: Rows, b: Rows): boolean => a === b || (a.length === b.length && a.every((x, i) => {
  const y = b[i]!;
  return x.data === y.data && x.status === y.status && (x.errorUpdateCount > 0) === (y.errorUpdateCount > 0) && sameFailure(x.error, y.error);
}));

/** Those with something to tell, and whether that is more than a time. */
const changed = new Map<Shared, boolean>();
let toldAt = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
function tellAll(): void {
  clearTimeout(timer);
  timer = undefined;
  if (changed.size === 0) return;
  toldAt = Date.now();
  const now = [...changed];
  changed.clear();
  // `gone`: its readers must draw again though no result changed, so the rows come as a new array.
  for (const [s] of now) s.rows = s.gone ? [...s.observer.getCurrentResult()] : s.observer.getCurrentResult();
  for (const [s, news] of now) for (const [read, heeded] of [...s.readers]) if (news || heeded()) read();
}
function tell(s: Shared): void {
  const rows = s.observer.getCurrentResult(), news = s.gone || !sameSaid(s.rows, rows);
  // Told a step later, or up to HOLD_MS, but never old: a place that draws meanwhile for another reason (the same answer, read by
  // useQueries beside it) sees this answer too. Else one drawing says "1 needs you" and "0 working" of the same chats.
  if (!s.gone) s.rows = rows;
  changed.set(s, news || changed.get(s) === true);
  const left = s.rows.length > FEW ? toldAt + HOLD_MS - Date.now() : 0;
  // More than a whole hold left: the clock was set back.
  if (left <= 0 || left > HOLD_MS) notifyManager.schedule(tellAll);
  // By the same way as every other answer, so that the pause after a slow drawing (answersTogether.ts) holds for these too.
  else timer ??= setTimeout(() => { timer = undefined; notifyManager.schedule(tellAll); }, left);
}

const isOn = (o: { readonly options: { readonly enabled?: unknown } }, q: Query): boolean => {
  const on = o.options.enabled;
  return (typeof on === 'function' ? (on as (q: Query) => unknown)(q) : on) !== false;
};
/** Another observer reads `q` too (the one that asks is counted already) and its own poll is not due yet. */
function polled(q: Query, every: QueryObserverOptions['refetchInterval']): boolean {
  if (q.observers.filter((o) => isOn(o, q)).length < 2) return false;
  // One that fails has its own, longer pause, and its last answer says nothing about that.
  if (q.state.status === 'error') return true;
  const ms = typeof every === 'function' ? every(q) : every;
  return typeof ms !== 'number' || Date.now() - q.state.dataUpdatedAt < ms;
}

function make(client: QueryClient, reads: Map<string, Shared>, sig: string, options: readonly QueryObserverOptions[]): Shared {
  const now = Date.now();
  for (const [k, s] of reads) if (s.readers.size === 0 && !s.end && now - s.made > UNUSED_MS) reads.delete(k);
  const s: Shared = { observer: undefined as never, readers: new Map(), rows: NONE, made: now, gone: false, moving: false, rested: false, end: null };
  s.observer = new QueriesObserver(client, options.map((o) => ({
    ...client.defaultQueryOptions(o), notifyOnChangeProps: [...FOLLOWED], _optimisticResults: 'optimistic' as const,
    refetchOnMount: (q: Query) => !(s.moving && polled(q, o.refetchInterval)),
  })));
  s.rows = s.observer.getCurrentResult();
  reads.set(sig, s);
  return s;
}

function start(client: QueryClient, reads: Map<string, Shared>, sig: string, s: Shared, moved: boolean): void {
  const cache = client.getQueryCache();
  if (s.rested && s.observer.getQueries().some((q) => cache.get(q.queryHash) !== q)) {
    // The cache let go of a read while all its places rested: the next drawing begins anew.
    s.gone = true;
    if (reads.get(sig) === s) reads.delete(sig);
    s.end = () => { s.end = null; changed.delete(s); };
    tell(s);
    return;
  }
  if (!reads.has(sig)) reads.set(sig, s);
  s.moving = moved;
  const off = s.observer.subscribe(() => tell(s));
  s.moving = false;
  // A place that rested (Activity) wakes without a new drawing: it is told what it was not told before the rest.
  if (s.rested && s.observer.getCurrentResult() !== s.rows) tell(s);
  // The cache let go of a read this holds (a cleared cache): the next drawing begins anew.
  const offCache = cache.subscribe((e) => {
    if (e.type !== 'removed' || s.gone || !s.observer.getQueries().includes(e.query)) return;
    s.gone = true;
    if (reads.get(sig) === s) reads.delete(sig);
    tell(s);
  });
  s.end = () => {
    s.end = null;
    s.rested = true;
    off();
    offCache();
    changed.delete(s);
    if (reads.get(sig) === s) reads.delete(sig);
  };
}

function join(client: QueryClient, reads: Map<string, Shared>, sig: string, s: Shared, read: () => void, heeded: () => boolean, moved: boolean): () => void {
  s.readers.set(read, heeded);
  if (!s.end) start(client, reads, sig, s, moved);
  else if (!moved) {
    for (const o of s.observer.getObservers()) {
      const q = o.getCurrentQuery();
      if (isOn(o, q) && q.state.data !== undefined && q.state.status !== 'error' && q.state.fetchStatus === 'idle'
        && typeof o.options.staleTime !== 'function' && q.isStaleByTime(o.options.staleTime)) void o.refetch({ cancelRefetch: false });
    }
  }
  return () => {
    s.readers.delete(read);
    // After the readers of this drawing have joined their next set: a read both hold is not broken off in between.
    if (s.readers.size === 0) queueMicrotask(() => { if (s.readers.size === 0) s.end?.(); });
  };
}

/** The results of the reads `options` makes, in their order. `sig` names them wholly: the same sig is the same reads with the same options.
 *  null: nothing is read (the hook stands beside a useQueries of its own). `heeds`: what this place takes from the times of the answers
 *  (answerTimes: from each of them); without it an answer that says the same as the last one draws nothing here. */
export function useOneSubscription(sig: string | null, options: () => readonly QueryObserverOptions[], heeds?: (rows: Rows) => unknown): Rows {
  const client = useQueryClient();
  let reads = byClient.get(client);
  if (!reads) byClient.set(client, reads = new Map());
  const s = sig === null ? null : reads.get(sig) ?? make(client, reads, sig, options());
  const mine = reads;
  const held = useRef<string | null>(null);
  const heeded = useRef<{ heeds: ((rows: Rows) => unknown) | undefined; took: unknown }>({ heeds: undefined, took: undefined });
  const subscribe = useCallback((read: () => void): (() => void) => {
    if (!s || sig === null) return nothing;
    const moved = held.current !== null && held.current !== sig;
    held.current = sig;
    return join(client, mine, sig, s, read, () => { const h = heeded.current; return !!h.heeds && !Object.is(h.heeds(s.rows), h.took); }, moved);
  }, [client, mine, sig, s]);
  const rows = useCallback(() => (s ? s.rows : NONE), [s]);
  const shown = useSyncExternalStore(subscribe, rows, rows);
  // What the drawing that stands took from the times.
  useLayoutEffect(() => { heeded.current = { heeds, took: heeds?.(shown) }; });
  return shown;
}
