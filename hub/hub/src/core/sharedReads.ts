// Reads that a dashboard tile and a page of the Hub both make: one route each, so a page's sample answers reach both.
import { execIndex } from './exec';
import { defineRoute } from './routes';

/** One computer's use at this moment. */
export const computerStatsRoute = defineRoute({ method: 'GET', path: '/computers/:id/stats', scope: 'realm' });
/** The stats of a project's computers in one read. */
export const projectStatsRoute = defineRoute({ method: 'GET', path: '/projects/:pid/stats', scope: 'realm' });
/** A whole server's use at this moment, by its rental. */
export const serverRuntimeRoute = defineRoute({ method: 'GET', path: '/rentals/:id/runtime', scope: 'base' });
/** The runs of one scheduled web request, newest first. The answer repeats `schedule_id`; a program that does not know the filter
 *  answers with every job and without it (kit/webcalls/runs.pure.ts). An answer can hold a key: no framed page reads it. */
export const webCallRunsRoute = defineRoute({ method: 'GET', path: '/api/v1/curl/jobs', scope: 'kit', kit: 'curl', index: 1, query: ['page', 'limit', 'schedule_id'], framed: false, maxBytes: 1024 * 1024 });
/** One run with what came back, its body written as a list of numbers: a mebibyte of it is an answer of about 280 KB. */
export const webCallRunRoute = defineRoute({ method: 'GET', path: '/api/v1/curl/jobs/:id', scope: 'kit', kit: 'curl', index: 1, framed: false, maxBytes: 1024 * 1024 });
/** The scripts of one Exec folder of a computer: every call names the folder (`index`). */
export const scriptListRoute = defineRoute({ method: 'GET', path: '/api/v1/exec/scripts/list', scope: 'kit', kit: 'exec', index: execIndex, query: ['recursive', 'metadata', 'include_comments'], maxBytes: 4 * 1024 * 1024 });
