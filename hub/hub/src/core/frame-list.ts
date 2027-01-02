// frame-list.ts: which addresses say themselves who may frame them. A computer's proxy gives the programs below a list of the pages
// that may show them ("* file:": every website, and pages opened from a file). A port of the person's own (`http`, `https`)
// carries none, and another website has its own rules.
//
// Why the Hub asks: Safari's engine shows no program with such a list in a page opened from a file. To it that page has no
// address, so no list can name it, and the frame stays empty without a word (Safari 26.0 and 27.2, tried with every form of the
// list). Chromium and Firefox go by the list. In a tab of its own the program opens as ever.
import { programOfPortUrl } from './hosts';

const LISTED: ReadonlySet<string> = new Set(['agent', 'browser', 'code', 'cron', 'daemon', 'desktop', 'display', 'exec', 'files', 'notes', 'notifications', 'pipe', 'run', 'sqlite', 'terminal', 'watch']);

/** Whether this address says who may frame it. */
export function framedByList(url: string): boolean {
  const program = programOfPortUrl(url)?.program;
  return program !== undefined && LISTED.has(program);
}
