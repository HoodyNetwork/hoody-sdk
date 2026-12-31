// A Bot the Feed opened: the Feed's link has two words more than the page's own addresses, from=feed and feed=<the entry's id>
// (/bots?sel=<key>&from=feed&feed=<id>). While they are there the Bot has a way back to that entry. They belong to that Bot:
// another one chosen on the page leaves them behind.

import { EXAMPLE, NEW, links as feedLinks } from '../feed/links';

/** In the place of a Feed's id on the tab "Feed": the Feeds this Bot can be put into. No Feed has it, so the Feed's view shows
 *  them (pages/feed/beside.tsx NoFeed). */
export const PUT = 'put';

/** Where "Back to the Feed" leads, or nothing for a Bot the Feed did not open. The id comes from the address, so it is taken only
 *  as letters, digits, "_" and "-", 64 at most; with any other the way leads to the Feed itself. */
export function backToFeed(from: string | undefined, feed: string | undefined): string | undefined {
  if (from !== 'feed') return undefined;
  return feed !== undefined && feed !== NEW && feed !== PUT && feed !== EXAMPLE && /^[A-Za-z0-9_-]{1,64}$/.test(feed) ? feedLinks.item(feed) : feedLinks.list;
}

/** The page's address at that tab and that Feed ('' where none is meant), everything else as it is. */
function atFeed(search: Readonly<Record<string, unknown>>, tab: string | undefined, feed: string): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(search)) if (k !== 'tab' && k !== 'feed' && k !== 'details' && typeof v === 'string') q.set(k, v);
  if (tab !== undefined) q.set('tab', tab);
  if (feed !== '') q.set('feed', feed);
  return `/bots?${q.toString()}`;
}

/** The tab "Feed" open at that Feed. */
export const feedTabOf = (search: Readonly<Record<string, unknown>>, feed: string): string => atFeed(search, 'feed', feed);

/** Messages, with that Feed for the side beside the conversation. The side itself is the browser's choice (InFeed.tsx useFeedSide). */
export const besideOf = (search: Readonly<Record<string, unknown>>, feed: string): string => atFeed(search, undefined, feed);

/** The Feed an address of before the tab means: the side stood in the address then (`details=feed`, `details=feed~<id>`).
 *  '' while none is named, null for every other address. */
export const feedOfSide = (details: string | undefined): string | null =>
  details === 'feed' ? '' : details?.startsWith('feed~') ? details.slice('feed~'.length) : null;

/** The page's address with another Bot chosen, the two words of the Feed left out and everything else as it is; nothing when they
 *  are not there. */
export function leaveFeed(search: Readonly<Record<string, unknown>>, key: string): string | undefined {
  if (search['from'] === undefined && search['feed'] === undefined) return undefined;
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(search)) if (k !== 'from' && k !== 'feed' && k !== 'sel' && typeof v === 'string') q.set(k, v);
  q.set('sel', key);
  return `/bots?${q.toString()}`;
}
