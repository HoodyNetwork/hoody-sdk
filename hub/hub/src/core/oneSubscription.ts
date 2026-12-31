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
//   - A result is as of its last answer: `isFetching` and `fetchStatus` are not followed (who shows "loading again" uses useQueries alone).
import { useCallback, useRef, useSyncExternalStore } from 'react';
import {
  QueriesObserver, notifyManager, useQueryClient, type Query, type QueryClient, type QueryObserverOptions, type QueryObserverResult,
} from '@tanstack/react-query';

export const FEW = 16;
export const HOLD_MS = 250;
const FOLLOWED = ['data', 'dataUpdatedAt', 'error', 'errorUpdatedAt', 'errorUpdateCount', 'status'] as const;
/** A subscription made by a drawing that React threw away is dropped after this. */
const UNUSED_MS = 10_000;

type Rows = readonly QueryObserverResult[];
interface Shared {
  observer: QueriesObserver; readers: Set<() => void>; rows: Rows; made: number; gone: boolean;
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

const changed = new Set<Shared>();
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
  for (const s of now) s.rows = s.gone ? [...s.observer.getCurrentResult()] : s.observer.getCurrentResult();
  for (const s of now) for (const read of [...s.readers]) read();
}
function tell(s: Shared): void {
  // Told a step later, or up to HOLD_MS, but never old: a place that draws meanwhile for another reason (the same answer, read by
  // useQueries beside it) sees this answer too. Else one drawing says "1 needs you" and "0 working" of the same chats.
  if (!s.gone) s.rows = s.observer.getCurrentResult();
  changed.add(s);
  const left = s.rows.length > FEW ? toldAt + HOLD_MS - Date.now() : 0;
  // More than a whole hold left: the clock was set back.
  if (left <= 0 || left > HOLD_MS) notifyManager.schedule(tellAll);
  else timer ??= setTimeout(tellAll, left);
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
  const s: Shared = { observer: undefined as never, readers: new Set(), rows: NONE, made: now, gone: false, moving: false, rested: false, end: null };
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

function join(client: QueryClient, reads: Map<string, Shared>, sig: string, s: Shared, read: () => void, moved: boolean): () => void {
  s.readers.add(read);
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
 *  null: nothing is read (the hook stands beside a useQueries of its own). */
export function useOneSubscription(sig: string | null, options: () => readonly QueryObserverOptions[]): Rows {
  const client = useQueryClient();
  let reads = byClient.get(client);
  if (!reads) byClient.set(client, reads = new Map());
  const s = sig === null ? null : reads.get(sig) ?? make(client, reads, sig, options());
  const mine = reads;
  const held = useRef<string | null>(null);
  const subscribe = useCallback((read: () => void): (() => void) => {
    if (!s || sig === null) return nothing;
    const moved = held.current !== null && held.current !== sig;
    held.current = sig;
    return join(client, mine, sig, s, read, moved);
  }, [client, mine, sig, s]);
  const rows = useCallback(() => (s ? s.rows : NONE), [s]);
  return useSyncExternalStore(subscribe, rows, rows);
}
