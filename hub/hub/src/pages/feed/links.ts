// Public hrefs of the Feed, and the one rule the Bots page shares with it: the only file other pages may import from this folder.
import { lazyPanel } from '@kit';

/** The question that takes a Bot out of a Feed, for the Bot's own page. Loaded at the press. */
export const TakeOut = lazyPanel(() => import('./parts/TakeOut'), 'TakeOut');

/** Which of a Bot's Feeds is meant where nobody named one: the one with the most questions, then one that runs, and one that was
 *  never started last. The line over the Bot's chat box and the view of its Feed (beside.tsx) both go by it, so they never say two. */
export function byNeed(a: Need, b: Need): number {
  return waitsOf(b) - waitsOf(a) || RANK(a) - RANK(b);
}
interface Need { state: string; waiting: number }
/** Nothing is asked while a Feed does not run, whatever its count says. */
const waitsOf = (f: Need): number => (f.state === 'running' ? f.waiting : 0);
const RANK = (f: Need): number => (f.state === 'running' ? 0 : f.state === 'new' ? 2 : 1);

/** Stands in the place of a Feed's id while a new one is begun and not made yet. The agent gives no such id. */
export const NEW = 'new';
/** Stands in the same place for the example of a card: beside a Bot it is shown without reading anything. */
export const EXAMPLE = 'example';

/** `earlier`: the cards of this visit; the others are views of the Feed itself. */
export type FeedSheet = 'earlier' | 'map' | 'made' | 'learned' | 'improve' | 'settings';

export const links = {
  list: '/feed',
  /** One Feed, at its next card. */
  item: (feed: string) => `/feed?feed=${encodeURIComponent(feed)}`,
  /** The three questions of a new Feed. Opening it makes nothing. */
  begin: '/feed?begin=1',
  /** The same for one Bot: it is in the new Feed from the start. */
  beginWith: (bot: string) => `/feed?begin=1&bot=${encodeURIComponent(bot)}`,
  /** What a Feed looks like, for whoever has none yet. */
  example: '/feed?example=1',
  sheet: (feed: string, sheet: FeedSheet) => `/feed?feed=${encodeURIComponent(feed)}&sheet=${sheet}`,
  /** Only the card, without the Hub around it. Opening it changes nothing and starts nothing. */
  card: (feed: string) => `/feed?view=card&feed=${encodeURIComponent(feed)}`,
} as const;

/** One of these, opened from a Bot's page (its row key): the Feed's page has a way back to that Bot, at its tab "Feed". */
export const fromBot = (path: string, bot: string): string => `${path}${path.includes('?') ? '&' : '?'}from=${encodeURIComponent(bot)}`;
