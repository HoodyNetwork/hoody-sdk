// The read-only actions' requests: a preview's thumbnail and first lines, and a search below a folder. Each takes the
// item as one multi-part path (core's `*parts`), so how deep it lies does not matter. Downloads, .zip and the program's
// viewer and editor are plain links (ro.ts fileLink), never requests of the Hub.
import { defineRoute } from '@core';

const kit = { scope: 'kit', kit: 'files', index: 1 } as const;
const AT = '/api/v1/files/*parts';

/** ?thumbnail&size, an image as a small picture (403 where thumbnails are off). */
export const thumbRoute = defineRoute({ method: 'GET', path: AT, ...kit, query: ['thumbnail', 'size'] });
/** ?lines=1-401 (TEXT_ASK), the first lines of a file as text/plain. */
export const linesRoute = defineRoute({ method: 'GET', path: AT, ...kit, query: ['lines'] });
/** ?q=, names and paths below a folder (at most 1,000 matches; 403 where search is
 *  off). The top folder has no documented search (GET /api/v1/files answers 404), so a search starts one part deep. */
export const FIND_BYTES = 4 * 1024 * 1024;
export const findRoute = defineRoute({ method: 'GET', path: AT, ...kit, query: ['q'], maxBytes: FIND_BYTES, timeoutMs: 30_000 });
/** The lines that hold a text, in the text files below a folder. The program stops after 30 s by
 *  itself and says `truncated`, so the Hub waits a little longer than that. */
export const textRoute = defineRoute({ method: 'GET', path: '/api/v1/files/grep/*parts', ...kit, query: ['pattern', 'fixed_string', 'ignore_case', 'max_count', 'max_matches'], maxBytes: FIND_BYTES, timeoutMs: 45_000 });
