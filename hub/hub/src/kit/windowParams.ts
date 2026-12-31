// Which parts of a page's address are a window that stands open over it, and the address without them: the place itself. A
// place that is kept (a tile of the Board) never opens a window by itself later, and never asks for another realm again.
//
// The words below open a form, a drawer or a sheet on every page that has them. A page may name more windows as it likes
// ("record"), and another page may use the same word for a filter, so those are known per page: from the hook that opens them
// (useDrawerParam), and from the list below, as a link may lead to a page that has not been drawn yet (windowParams.test.ts
// holds the list against the pages).
const ALWAYS = ['win', 'new', 'edit', 'drawer', 'sheet', 'details', 'open_realm'] as const;
export const PAGE_WINDOWS: Readonly<Record<string, readonly string[]>> = {
  ai: ['picker', 'run'],
  billing: ['docsel', 'order'],
  bots: ['bot', 'msg', 'program', 'rights', 'settings', 'wsel'],
  domains: ['code', 'contact', 'nameservers', 'owner', 'privacy', 'quote', 'record', 'records', 'renewal'],
  mail: ['all', 'fwd', 'label', 'program', 'remove', 'reply', 'retire', 'share'],
  tunnels: ['setup'],
};
const names = new Map<string, Set<string>>(Object.entries(PAGE_WINDOWS).map(([page, list]) => [page, new Set(list)]));
const pageOf = (path: string): string => (path.split(/[?#]/)[0]!.split('/')[1] ?? '').toLowerCase();

/** The page at `path` opens a window under this name. */
export function noteWindowParam(path: string, param: string): void {
  const page = pageOf(path);
  const known = names.get(page);
  if (known) known.add(param);
  else names.set(page, new Set([param]));
}

/** Where one of the words above is a filter of the page, so it stays with the place: the time range of Logs. */
const FILTERS: Readonly<Record<string, readonly string[]>> = { logs: ['win'] };

/** The address without its fragment and without a window that stands open. */
export function placeOnly(href: string): string {
  const [path = '/', query = ''] = href.split('#')[0]!.split('?');
  const q = new URLSearchParams(query);
  const page = pageOf(path);
  for (const name of [...ALWAYS, ...(names.get(page) ?? [])]) if (!FILTERS[page]?.includes(name)) q.delete(name);
  const rest = q.toString();
  return rest ? `${path}?${rest}` : path;
}
