// The reads of "While you were away" that Home alone sends. The programs and the Bot lists are core's shared reads.
import { aliasRoutes, aliasRowsOf, botIdOk, botRealmOk, defineQuery, defineRoute, programRoutes, type AliasRow, type Target } from '@core';

/** The most the API gives in one page of events. */
export const EVENTS_MAX = 500;
/** The newest rows of a Bot's log: enough for its last reply and a fair count. */
export const LOG_MAX = 30;
/** The answers stand while the person reads: nothing here is asked again by itself. */
const STILL = 5 * 60_000;

export const awayRoutes = {
  events: defineRoute({ method: 'GET', path: '/events', scope: 'realm', query: ['start_date', 'sort_by', 'sort_order', 'limit'] }),
  entries: defineRoute({ method: 'GET', path: '/api/v1/cron/entries', scope: 'kit', kit: 'cron', index: 1, query: ['page', 'limit'], framed: false, maxBytes: 4 * 1048576 }),
  log: defineRoute({ method: 'GET', path: '/bots/:id/log', scope: 'agent', realm: 'bot', query: ['tail', 'limit'] }),
} as const;

/** One read for the whole account: mail, links and computers. */
export const eventsQuery = defineQuery<unknown, unknown, number>(awayRoutes.events, {
  input: (from) => ({ query: { start_date: new Date(from).toISOString(), sort_by: 'created_at', sort_order: 'desc', limit: EVENTS_MAX } }),
  staleTime: STILL,
  keepFailed: true,
});
/** The names of the links, read only when an event is about one. */
export const linksQuery = defineQuery<unknown, AliasRow[]>(aliasRoutes.list, { select: aliasRowsOf, staleTime: STILL, keepFailed: true });
/** One read per running computer: its schedules, each with its last run. */
export const entriesQuery = defineQuery<unknown, unknown, Target>(awayRoutes.entries, {
  input: (target) => ({ target, query: { page: 1, limit: 200 } }),
  staleTime: STILL,
  keepFailed: true,
});
/** A computer's programs: the page asks for them anyway (what needs a look, which websites run). */
export const programsQuery = defineQuery<unknown, unknown, Target>(programRoutes.overview, { input: (target) => ({ target }), staleTime: STILL, keepFailed: true });

export interface LogOf {
  readonly target: Target;
  readonly id: string;
  readonly realm: string;
}
export const logQuery = defineQuery<unknown, unknown, LogOf>(awayRoutes.log, {
  input: ({ target, id, realm }) => ({ target, params: { id: botIdOk(id) ? id : '' }, realm: botRealmOk(realm) ? realm : undefined, query: { tail: 'true', limit: LOG_MAX } }),
  staleTime: STILL,
  keepFailed: true,
});
