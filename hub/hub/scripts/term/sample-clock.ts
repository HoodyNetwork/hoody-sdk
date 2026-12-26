// The time the sample world is made at, in a terminal test process. Many sample modules take "now" once, while they load
// (`const NOW = Date.now()`, a list of rows with times): in one process that was the real time when the first file to load them
// drew without renderPage, and the fixture clock's (clock.ts) otherwise. A later file then drew chats of "today" 45 days
// after the page's own clock, and its groups were others (kit/data/group-gap.term after term/shell/page-hint-typing.term).
//
// So test-preload.ts has the loader put this around every sample module: the fixture clock is held while the module's own code
// runs, and given back after it. What a sample reads later, at a request, is the clock of the test that asks. The page's own
// code is never touched, nor any process but `bun test`.
import path from 'node:path';
import { SRC } from './resolve';

const CLOCK = path.join(import.meta.dirname, 'clock.ts');

/** Whether a module under hub/src holds samples, by its path: a fixture file, or a file of a `sample` folder. */
export function isSampleModule(file: string): boolean {
  const rel = path.relative(SRC, file);
  return !rel.startsWith('..') && /fixture|(?:^|\/)samples?\//i.test(rel) && !/\.(?:test|spec)\.[mc]?tsx?$/.test(rel);
}

/** The code of a sample module with the fixture clock held around it; any other module's as it is. Its lines keep their numbers.
 *  The modules it imports run before it, each with a hold of its own. */
export function onFixtureClock(file: string, code: string): string {
  if (!isSampleModule(file)) return code;
  return `import { holdFixtureClock as __hubHoldClock } from ${JSON.stringify(CLOCK)}; const __hubGiveClock = __hubHoldClock(); ${code}\n;__hubGiveClock();\n`;
}
