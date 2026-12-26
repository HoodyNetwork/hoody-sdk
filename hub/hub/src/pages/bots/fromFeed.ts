// A Bot the Feed opened: the Feed's link has two words more than the page's own addresses, from=feed and feed=<the entry's id>
// (/bots?sel=<key>&from=feed&feed=<id>). While they are there the Bot has a way back to that entry. They belong to that Bot:
// another one chosen on the page leaves them behind.

import { links as feedLinks } from '../feed/links';

/** Where "Back to the Feed" leads, or nothing for a Bot the Feed did not open. The id comes from the address, so it is taken only
 *  as letters, digits, "_" and "-", 64 at most; with any other the way leads to the Feed itself. */
export function backToFeed(from: string | undefined, feed: string | undefined): string | undefined {
  if (from !== 'feed') return undefined;
  return feed !== undefined && /^[A-Za-z0-9_-]{1,64}$/.test(feed) ? feedLinks.item(feed) : feedLinks.list;
}

/** The page's address with another Bot chosen, the two words of the Feed left out and everything else as it is; nothing when they
 *  are not there. */
export function leaveFeed(search: Readonly<Record<string, unknown>>, key: string): string | undefined {
  if (search['from'] === undefined && search['feed'] === undefined) return undefined;
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(search)) if (k !== 'from' && k !== 'feed' && k !== 'sel' && typeof v === 'string') q.set(k, v);
  q.set('sel', key);
  return `/bots?${q.toString()}`;
}
