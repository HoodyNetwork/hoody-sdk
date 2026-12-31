// What happened to a computer (started, stopped, failed ...) and how often its addresses were asked for this month.
//
// Contract, in plain words:
//   - Both are read from the Hoody API, and only the owner of the computer's project may read them: a refusal shows nothing.
//   - A change that the regular check found on the computer itself has the time at which it was found, not when it happened.
//     Such an event is marked `seen`, and its words say so.
//   - The API keeps events for some months only: a computer with none in the list has not "never been started".
//   - Requests: counted by calendar month (UTC). Where the server does not count at all, there is no figure; where a part could not
//     be read, the figure is the least there was (`least`), never the whole.
import { coreSource, defineRoute, useCan } from '@core';

export const eventsRoute = defineRoute({ method: 'GET', path: '/computers/:id/status-logs', scope: 'realm', query: ['limit'] });
export const requestsRoute = defineRoute({ method: 'GET', path: '/computers/:id/proxy-usage', scope: 'realm', query: ['from', 'to'] });

export type EventKind = 'created' | 'started' | 'resumed' | 'restarted' | 'stopped' | 'paused' | 'failed' | 'other';
/** Who did it: an account (its id), the regular check that found it, or what became of its server. null: the answer does not say. */
export type EventBy = { readonly user: string } | 'check' | 'server' | null;
export interface ComputerEvent { readonly id: string; readonly kind: EventKind; readonly at: number; readonly seen: boolean; readonly by: EventBy }
export interface Requests { readonly count: number; readonly least: boolean }

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function kindOf(from: unknown, to: unknown, operation: unknown): EventKind {
  if (to === 'failed') return 'failed';
  if (to === 'stopped') return 'stopped';
  if (to === 'paused') return 'paused';
  if (to !== 'running') return 'other';
  if (operation === 'restart') return 'restarted';
  return from === 'paused' ? 'resumed' : from === null || from === 'creating' || from === 'claiming' || from === 'copying' ? 'created' : 'started';
}

function byOf(trigger: unknown, actor: unknown): EventBy {
  if (trigger === 'sync_scheduler') return 'check';
  if (trigger === 'server_expiration' || trigger === 'server_reinstall') return 'server';
  return typeof actor === 'string' && actor ? { user: actor } : null;
}

const timeOf = (r: Record<string, unknown>): number => (typeof r.transition_time === 'string' ? Date.parse(r.transition_time) : NaN);

/** The newest first; null when the answer is no such list. States on the way (creating, copying ...) are no events. A computer can be
 *  made ready in advance, days before somebody asks for one, and is then claimed: what the list says from before that is not theirs. */
export function eventsOf(body: unknown): ComputerEvent[] | null {
  const rows = obj(obj(body).data).logs;
  if (!Array.isArray(rows)) return null;
  const claims = rows.map(obj).filter((r) => r.from_status === 'claiming' || r.to_status === 'claiming').map(timeOf).filter(Number.isFinite);
  const since = claims.length ? Math.min(...claims) : -Infinity;
  return rows.flatMap((x: unknown): ComputerEvent[] => {
    const r = obj(x);
    const at = timeOf(r);
    if (at < since) return [];
    const kind = kindOf(r.from_status ?? null, r.to_status, obj(r.metadata).operation);
    return typeof r.id === 'string' && Number.isFinite(at) && kind !== 'other' ? [{ id: r.id, kind, at, seen: r.triggered_by === 'sync_scheduler', /* Who asked for a start is not who made it fail. */ by: kind === 'failed' ? null : byOf(r.triggered_by, obj(r.metadata).actor_user_id) }] : [];
  }).sort((a, b) => b.at - a.at);
}

/** null: this server does not count, or the answer says nothing. */
export function requestsOf(body: unknown): Requests | null {
  const d = obj(obj(body).data);
  const count = obj(d.totals).requests;
  if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) return null;
  const states = Array.isArray(d.sources) ? (d.sources as unknown[]).map((x) => obj(x).status) : [];
  if (!states.length || states.every((s) => s !== 'ok' && s !== 'partial')) return null;
  const least = d.coverage_complete !== true;
  return least && count === 0 ? null : { count, least };
}

/** The month that runs now, as the API names it. */
export const monthOf = (now: Date): string => now.toISOString().slice(0, 7);

const EVENTS = 20;
const source = coreSource('computers', {
  reads: {
    events: { route: eventsRoute, input: (v: { id: string }) => ({ params: { id: v.id }, query: { limit: EVENTS } }), select: (raw) => ({ list: eventsOf(raw) }) },
    requests: { route: requestsRoute, input: (v: { id: string; month: string }) => ({ params: { id: v.id }, query: { from: v.month, to: v.month } }), select: (raw) => ({ requests: requestsOf(raw) }) },
  },
});

/** `status`: another state of the computer is another event, so the list is read again. */
export function useEvents(id: string, status: string) {
  const may = useCan('computers.actions.logs');
  const q = source.useQuery<{ list: ComputerEvent[] | null }, { id: string; status: string }>('events', { id, status }, { enabled: may && !!id });
  return { ...q, may, list: q.data?.list };
}

export function useRequests(id: string): Requests | null {
  const q = source.useQuery<{ requests: Requests | null }, { id: string; month: string }>('requests', { id, month: monthOf(new Date()) }, { enabled: !!id });
  return q.data?.requests ?? null;
}
