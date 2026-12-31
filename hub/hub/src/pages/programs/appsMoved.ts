// The apps opened on a computer stand on the Apps page. An address of the old Apps tab (?tab=apps) leads there with what
// it pointed at. The windows that start something (Run a program, Keep a program running) stay on this page: such an
// address loses its tab only.
import { RUN_WIN, links as appLinks } from '../apps/links';
import { KEEP_WIN } from './links';

/** What an address of the old Apps tab carries. */
export interface AppsAsk { appsel?: string | undefined; appf?: string | undefined; win?: string | undefined; launch?: string | undefined; new?: string | undefined }

/** Whether the Apps page has the list of opened apps: asked of its own links, so two pages can never send to each other. */
export const appsMoved = (): boolean => appLinks.list.startsWith('/apps');

/** The states the list of opened apps can be filtered by; they have the same names there. */
const FILTERS: readonly string[] = ['running', 'stopped', 'attention'];

/** Where an address of the old Apps tab goes: a Hub path, or 'stay' (this page, without the tab). The old tab's search,
 *  order and page number are not taken along. */
export function appsGo(ask: AppsAsk): string {
  if (ask.win === RUN_WIN || ask.win === KEEP_WIN || ask.launch === '1' || ask.new === '1') return 'stay';
  if (!ask.appsel) return `${appLinks.list}${ask.appf && FILTERS.includes(ask.appf) ? `&appf=${ask.appf}` : ''}`;
  return `${appLinks.app(ask.appsel)}${ask.win === 'app-stop' || ask.win === 'app-dismiss' ? `&win=${ask.win}` : ''}`;
}
