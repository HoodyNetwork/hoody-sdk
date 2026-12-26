// Public hrefs of the Feed, and the one rule the Bots page shares with it: the only file other pages may import from this folder.

/** Which of a Bot's Feeds is meant where nobody named one: the one with the most questions, then one that runs, and one that was
 *  never started last. The line over the chat box and the view beside it (beside.tsx) both go by it, so they never say two. */
export function byNeed(a: Need, b: Need): number {
  return waitsOf(b) - waitsOf(a) || RANK(a) - RANK(b);
}
interface Need { state: string; waiting: number }
/** Nothing is asked while a Feed does not run, whatever its count says. */
const waitsOf = (f: Need): number => (f.state === 'running' ? f.waiting : 0);
const RANK = (f: Need): number => (f.state === 'running' ? 0 : f.state === 'new' ? 2 : 1);

export type FeedSheet = 'map' | 'made' | 'learned' | 'improve' | 'settings';

export const links = {
  list: '/feed',
  /** One Feed, at its next card. */
  item: (feed: string) => `/feed?feed=${encodeURIComponent(feed)}`,
  /** The three questions of a new Feed. Opening it makes nothing. */
  begin: '/feed?begin=1',
  /** The same for one Bot: it is in the new Feed from the start. */
  beginWith: (bot: string) => `/feed?begin=1&bot=${encodeURIComponent(bot)}`,
  sheet: (feed: string, sheet: FeedSheet) => `/feed?feed=${encodeURIComponent(feed)}&sheet=${sheet}`,
  /** Only the card, without the Hub around it. Opening it changes nothing and starts nothing. */
  card: (feed: string) => `/feed?view=card&feed=${encodeURIComponent(feed)}`,
} as const;
