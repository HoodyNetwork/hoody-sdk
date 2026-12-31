// ownData.ts: a dashboard's own data: what a person chose behind each entry of a theme document, and reading it.
//
// Contract, in plain words:
//   - The document says what is needed ("sign-ups for the app"), never where it is. The person's choice is an OwnConnection,
//     kept beside the document and never part of it (kit/theme/v3/connections.ts, with its one strict reader).
//   - A `values` entry is a script on the person's own computer that answers JSON. useOwnData reads it with kit-io run():
//     GET only, 256 KiB (run's bound), OWN_TIMEOUT_MS, never retried at once, again after the entry's time (30 seconds at
//     the most often), only while the page is seen. Two entries on one script share one read.
//   - A choice holds for the shape it was made for. An entry whose shape was changed since (a script that does something,
//     now to be read) counts as not connected, so its old address is never called in the new way.
//   - A failed read keeps the last good answer with its time (`late`). With none, the reason stands alone. Nothing here
//     turns a missing answer into a value.
//   - A `script` entry DOES something. No read here ever calls one: useOwnData skips every entry that is not `values`.
import { useQueries } from '@tanstack/react-query';
import { useMemo } from 'react';
import { buildPortUrl, routingNode } from './hosts';
import { computerDisplayState, computerSel } from './computer';
import { execIndex } from './exec';
import { run } from './kit-io';
import { useComputersAll, type ComputerWire } from './power';
import { prefix, queryClient, useCore } from './query';
import { defineRoute } from './routes';
import { isPlainRecord } from './shape';
import type { Target } from './ctx';
import type { OwnConnection, OwnConnections } from '../kit/theme/v3/connections';
import type { OwnEntry } from '../kit/theme/v3/tiles';
import type { HubPage, Reading, Trouble } from '../kit/tiles/tile.read';

export { connectionOf, connectionsOf, type OwnConnection, type OwnConnections } from '../kit/theme/v3/connections';
/** A connection to a script, for either use of one. */
export type OwnScript = Extract<OwnConnection, { readonly folder: number }>;

/** Where a chosen computer stands: on and reachable, or why nothing can be read from it. */
export type OwnComputer = { readonly target: Target; readonly name: string; readonly sel: string } | { readonly why: Trouble | 'loading' };

/** What is gone, with the entry it was chosen for: a tile of several entries offers a new choice for the right one. */
export const goneFor = (why: Trouble, e: Pick<OwnEntry, 'id' | 'shape'>): Trouble => (why.w === 'gone' ? { w: 'gone', ask: { id: e.id, shape: e.shape } } : why);

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
/** One chosen computer among the listed ones. `whole`: the list is known to be all of them (then a missing one is gone). */
export function ownComputer(id: string, rows: readonly ComputerWire[] | null, o: { whole: boolean; more: boolean; failed: boolean; everyRealm: boolean }): OwnComputer {
  const row = rows?.find((r) => r.id === id);
  if (!row) {
    if ((rows === null || o.more) && !o.failed) return { why: 'loading' };
    if (o.failed) return { why: { w: 'unreachable' } };
    if (!o.everyRealm) return { why: { w: 'realm' } };
    return { why: o.whole ? { w: 'gone' } : { w: 'unreachable' } };
  }
  const name = text(row.name);
  const sel = computerSel({ id, name });
  const state = computerDisplayState(row.status);
  if (state === 'gone') return { why: { w: 'gone' } };
  if (state !== 'running') {
    const to = `/computers?sel=${encodeURIComponent(sel)}`;
    return { why: state === 'stopped' ? { w: 'asleep', computer: name, to } : { w: 'notOn', computer: name, state: state === 'attention' ? 'unknown' : state, to } };
  }
  const node = routingNode(row);
  const project = text(row.project_id);
  return node && project ? { target: { project: { id: project }, container: { id, server_name: node } }, name, sel } : { why: { w: 'unreachable' } };
}

/** The computers a dashboard's connections name, found in the shown realm's list; nothing is read while `on` is false. */
export function useOwnComputers(on: boolean): (id: string) => OwnComputer {
  const core = useCore();
  const all = useComputersAll({ enabled: on });
  const everyRealm = core.realm === 'all';
  const { rows, complete, more, failed } = all;
  return useMemo(() => (id: string) => ownComputer(id, rows, { whole: complete, more, failed, everyRealm }), [rows, complete, more, failed, everyRealm]);
}

/** The read of a script that answers a `values` entry (its fixtures and tests name it). */
export const ownRoute = defineRoute({ method: 'GET', path: '/', scope: 'kit', kit: 'exec', index: execIndex, run: true });
export const OWN_TIMEOUT_MS = 10_000;
const EVERY_DEFAULT = 60;
const EVERY_LEAST = 30;
/** After a failed read the next one waits at least this long. */
const EVERY_FAILED = 120;

/** A failed read, thrown to the query so that it keeps the last good answer. */
class OwnFailure extends Error {
  constructor(readonly why: Trouble | null) { super('own data'); }
}
/** Why a read failed, from run()'s rejection; null: the page moved on (another account or realm), nothing to say. */
export function troubleOf(e: unknown, slow: boolean): Trouble | null {
  if (e instanceof OwnFailure) return e.why;
  if (slow) return { w: 'slow' };
  const x = isPlainRecord(e) ? e : {};
  if (x.stale === true || x.kind === 'aborted' || x.kind === 'stale') return null;
  if (x.kind === 'too_large') return { w: 'tooLarge' };
  if (x.code === 'TIMEOUT') return { w: 'slow' };
  if (x.status === 401 || x.status === 403 || x.kind === 'forbidden' || x.code === 'INSUFFICIENT_PERMISSIONS' || x.code === 'FRAMED_ACTION_REFUSED') return { w: 'noAccess' };
  return { w: 'unreachable' };
}

/** What a script answered, or the reason it cannot be used. */
export function answerOf(status: number, body: string): unknown {
  if (status === 401 || status === 403) throw new OwnFailure({ w: 'noAccess' });
  if (status === 404) throw new OwnFailure({ w: 'gone' });
  if (status < 200 || status > 299) throw new OwnFailure({ w: 'refused', status });
  try { return JSON.parse(body) as unknown; } catch { throw new OwnFailure({ w: 'notJson' }); }
}

async function readOwn(c: OwnScript, target: Target, signal: AbortSignal): Promise<unknown> {
  const stop = new AbortController();
  const end = () => stop.abort();
  let slow = false;
  const timer = setTimeout(() => { slow = true; end(); }, OWN_TIMEOUT_MS);
  signal.addEventListener('abort', end, { once: true });
  try {
    const r = await run(ownRoute, target, c.path, { index: c.folder, signal: stop.signal });
    return answerOf(r.status, r.body);
  } catch (e) {
    throw new OwnFailure(troubleOf(e, slow));
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', end);
  }
}

/** In the key of every read of a `values` entry (dashboardActions.ts asks for them anew after a press). */
export const OWN = 'own-data';
interface Asked { key: string; c: OwnScript; every: number; ids: string[] }
/** The scripts behind the `values` entries, each once, with the shortest time asked for. */
export function askedOf(entries: readonly OwnEntry[], connections: OwnConnections): Asked[] {
  const out = new Map<string, Asked>();
  for (const e of entries) {
    const c = connections[e.id];
    if (e.shape !== 'values' || c?.shape !== 'values') continue;
    const every = Math.max(EVERY_LEAST, e.every === 'default' ? EVERY_DEFAULT : e.every);
    const key = `${c.computer} ${c.folder} ${c.path}`;
    const had = out.get(key);
    if (had) { had.ids.push(e.id); had.every = Math.min(had.every, every); } else out.set(key, { key, c: c as Asked['c'], every, ids: [e.id] });
  }
  return [...out.values()];
}

export interface OwnData {
  values: (id: string) => Reading<unknown>;
  page: (id: string) => Reading<HubPage>;
  /** Reads these entries again now (the person's "Try again"); one that is being read is left alone. */
  again: (ids: readonly string[]) => void;
}

/** The answers behind a dashboard's own data entries, read while the page is seen. `find`: useOwnComputers' lookup. */
export function useOwnData(entries: readonly OwnEntry[], connections: OwnConnections, find: (id: string) => OwnComputer): OwnData {
  const s = useCore();
  const asked = askedOf(entries, connections).map((a) => ({ ...a, at: find(a.c.computer) }));
  const keyOf = (a: Asked) => [...prefix(s), OWN, a.c.computer, a.c.folder, a.c.path];
  const results = useQueries({
    queries: asked.map((a) => ({
      queryKey: keyOf(a),
      queryFn: ({ signal }: { signal: AbortSignal }) => ('target' in a.at ? readOwn(a.c, a.at.target, signal) : Promise.reject(new OwnFailure({ w: 'unreachable' }))),
      enabled: 'target' in a.at && s.account !== null && !s.loggingOut,
      staleTime: a.every * 1000,
      refetchInterval: (q: { state: { status: string } }) => 1000 * (q.state.status === 'error' ? Math.max(EVERY_FAILED, a.every) : a.every),
      // Never from a hidden page; shown again, at once when the answer is older than its time.
      refetchIntervalInBackground: false,
      refetchOnWindowFocus: true,
      retryOnMount: false,
      retry: false,
    })),
  });

  const values = (id: string): Reading<unknown> => {
    const entry = entries.find((e) => e.id === id);
    const i = asked.findIndex((a) => a.ids.includes(id));
    if (!entry) return { s: 'no', why: { w: 'gone' } };
    if (i < 0) return { s: 'no', why: { w: 'connect', id, says: entry.says, shape: entry.shape } };
    const { at } = asked[i]!;
    const q = results[i]!;
    const why: Trouble | null = 'why' in at ? (at.why === 'loading' ? null : at.why) : q.isError ? (q.error instanceof OwnFailure ? q.error.why : { w: 'unreachable' }) : null;
    if (q.data !== undefined) return { s: 'ok', v: q.data, at: q.dataUpdatedAt, ...(why ? { late: why } : {}) };
    return why ? { s: 'no', why: goneFor(why, entry) } : { s: 'loading' };
  };

  const page = (id: string): Reading<HubPage> => {
    const entry = entries.find((e) => e.id === id);
    const c = connections[id];
    if (!entry) return { s: 'no', why: { w: 'gone' } };
    if (entry.shape !== 'page' || c?.shape !== 'page') return { s: 'no', why: { w: 'connect', id, says: entry.says, shape: entry.shape } };
    const at = find(c.computer);
    if ('why' in at) return at.why === 'loading' ? { s: 'loading' } : { s: 'no', why: goneFor(at.why, entry) };
    const [program, port] = 'exec' in c.at ? (['exec', c.at.exec] as const) : (['http', c.at.http] as const);
    const base = buildPortUrl(at.target.project, at.target.container, program, port);
    return base ? { s: 'ok', v: { url: base + c.path, name: entry.says } } : { s: 'no', why: { w: 'unreachable' } };
  };

  const again = (ids: readonly string[]): void => {
    asked.forEach((a, i) => {
      if (a.ids.some((id) => ids.includes(id)) && 'target' in a.at && results[i]!.fetchStatus === 'idle') void queryClient.refetchQueries({ queryKey: keyOf(a), exact: true });
    });
  };
  return { values, page, again };
}
