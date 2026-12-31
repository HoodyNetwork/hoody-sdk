// Reads that a dashboard tile and a page of the Hub both make: one route each, so a page's sample answers reach both.
import { execIndex } from './exec';
import { defineRoute } from './routes';

/** One computer's use at this moment. */
export const computerStatsRoute = defineRoute({ method: 'GET', path: '/computers/:id/stats', scope: 'realm' });
/** The stats of a project's computers in one read. */
export const projectStatsRoute = defineRoute({ method: 'GET', path: '/projects/:pid/stats', scope: 'realm' });
/** A whole server's use at this moment, by its rental. */
export const serverRuntimeRoute = defineRoute({ method: 'GET', path: '/rentals/:id/runtime', scope: 'base' });
/** The scripts of one Exec folder of a computer: every call names the folder (`index`). */
export const scriptListRoute = defineRoute({ method: 'GET', path: '/api/v1/exec/scripts/list', scope: 'kit', kit: 'exec', index: execIndex, query: ['recursive', 'metadata', 'include_comments'], maxBytes: 4 * 1024 * 1024 });
