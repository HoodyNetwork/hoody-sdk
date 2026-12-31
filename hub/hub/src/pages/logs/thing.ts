// The one thing a Logs address was opened for (a web address, a program, a script) and the way back to it. Pure.
import { LIMITS, piece } from './rules';

/** Up to 197 characters: with its slashes it still fits the search (rules.ts LIMITS.searchLen). */
const HOST = /^(?=.{4,197}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
/** The pages a thing with a log stands on. */
const PAGES = ['ai', 'apps', 'bots', 'browsers', 'computers', 'domains', 'mail', 'programs', 'schedules', 'scripts', 'tunnels', 'vms'];

/** The host a link names, or undefined for anything that is none. */
export const hostOf = (v: string | undefined): string | undefined => (v !== undefined && HOST.test(v) ? v.toLowerCase() : undefined);

/** The place a link leads back to: a page of the Hub that holds such things, never anything else. */
export function backOf(v: string | undefined): { page: string; path: string } | undefined {
  if (!v || v.length > 600 || /[\\#\s]|(?:\.|%2e){2}/i.test(v)) return undefined;
  const page = /^\/([a-z]+)(?=[/?]|$)/.exec(v)?.[1];
  return page && PAGES.includes(page) && !v.startsWith(`/${page}//`) ? { page, path: v } : undefined;
}

/** A port as a link writes it. */
export function portOf(v: string | undefined): number | undefined {
  const n = v !== undefined && /^\d{1,5}$/.test(v) ? Number(v) : 0;
  return n >= 1 && n <= 65535 ? n : undefined;
}

type Search = Readonly<Record<string, string | undefined>>;
/** The sources whose lines hold the address a visitor used; in every other one its host finds nothing. */
export const holdsAddress = (source: string): boolean => source === 'visits' || source === 'everything';

/** The piece of an address that stands for the thing a link names (logic.ts ViewState.address). A web address stands between its
 *  slashes (notes.example alone would also find release-notes.example), and a port of the computer is the piece its own addresses
 *  have ("…-http-3000.…", as the proxy writes them). A Bot's calls are written without their host: its link names the id of its
 *  address instead (ViewState.bot), and its host is only the name shown. */
export function addressOf(search: Search): string | undefined {
  if (search.bot) return undefined;
  const host = hostOf(search.host);
  const port = search.host ? undefined : portOf(search.behind); // a host that cannot be searched is not its port either
  return host ? `//${host}/` : port === undefined ? undefined : `http-${port}.`;
}

/** Whether the lines are the address's own. A search the log cannot look for inside an address looks at every line instead (rules.ts
 *  piece); the address is there again once that search is cleared. */
export const showsAddress = (v: { source: string; search: string; address?: string }): boolean =>
  v.address !== undefined && holdsAddress(v.source) && piece(v.address, v.search) !== null;

/** The search for a kind of problem by its path. One port has addresses of its own, and a path is only found inside one of them: the
 *  newest line of that kind names it. */
export function kindSearch(address: string | undefined, path: string, url: unknown): string {
  if (address === undefined || address.startsWith('//')) return path;
  const host = /^[a-z]+:(\/\/[^/?#]+)/i.exec(String(url ?? ''))?.[1];
  return host?.toLowerCase().includes(address) ? (host + path).slice(0, LIMITS.searchLen) : path;
}

/** What of the link stays in the address while a view is still about its thing: the same web address, Bot, program or script. */
export function keptThing(search: Search, next: { source: string; program: string | null; script: string | null; bot?: string; address?: string }): Record<string, string | undefined> {
  const from = backOf(search.from)?.path;
  if (search.bot) return next.source === 'bots' && next.bot === search.bot ? { host: hostOf(search.host), from } : {};
  if (next.address !== undefined && holdsAddress(next.source) && next.address === addressOf(search)) return { host: hostOf(search.host), behind: portOf(search.behind)?.toString(), from };
  const same = (next.source === 'programs' && !!next.program && next.program === search.program) || (next.source === 'scripts' && !!next.script && next.script === search.script);
  return same ? { from } : {};
}
