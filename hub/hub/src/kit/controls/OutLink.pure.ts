import { secretHref, webAddress } from './Link.pure';

/** Where the link leads, for the line below it: the whole address when nothing is left out, else only its host (a query or
 *  a fragment is never shown, and a path without it would look like an address to type). '' for one that holds an id. */
export function shortAddress(url: string): string {
  if (!webAddress(url) || secretHref(url)) return '';
  const { host, pathname } = new URL(url);
  return pathname === '/' || /[?#]/.test(url) ? host : host + pathname;
}
