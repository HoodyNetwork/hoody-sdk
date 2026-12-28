// Which Feeds a Bot is in, out of what its computer's agent lists (GET /feeds of the Bot's own realm). Only what the Bot's page
// says is read here; the Feed's own page reads the whole of it (pages/feed/parse.ts).

import { byNeed } from '../feed/links';

export interface BotFeed {
  id: string;
  name: string;
  /** As the agent says it: `new`, `running`, `paused`, or one this page does not know. */
  state: string;
  bots: readonly string[];
  /** By Bot, how many cards with its name ask the person something now. Empty while the Feed is not running: nothing is asked then.
   *  An older agent says only how many the whole Feed has. That is not a number of any one Bot, so none is said. */
  asks: Readonly<Record<string, number>>;
}

/** A Feed as one of its Bots has it. */
export interface OwnFeed extends BotFeed {
  /** What this Bot asks in it; 0 also where the agent does not say it. */
  waits: number;
}

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);

function asksOf(attached: unknown): Record<string, number> {
  const rows = Array.isArray(attached) ? attached.filter(isObj) : [];
  return Object.fromEntries(rows.flatMap(({ bot, waiting }): [string, number][] =>
    typeof bot === 'string' && typeof waiting === 'number' && Number.isInteger(waiting) && waiting > 0 ? [[bot, waiting]] : []));
}

/** GET /feeds. An answer that is no list is an error; a row that cannot be read is left out, so nothing is said of it. */
export function botFeedsOf(raw: unknown): BotFeed[] {
  if (!isObj(raw) || !Array.isArray(raw.feeds)) throw new Error('bots: unreadable feeds');
  return raw.feeds.flatMap((f: unknown): BotFeed[] => {
    if (!isObj(f) || typeof f.id !== 'string' || f.id === '' || typeof f.name !== 'string' || f.name === '' || !Array.isArray(f.bots)) return [];
    return [{
      id: f.id,
      name: f.name,
      state: typeof f.state === 'string' ? f.state : '',
      bots: f.bots.filter((b): b is string => typeof b === 'string'),
      asks: f.state === 'running' ? asksOf(f.attached) : {},
    }];
  });
}

/** The Feeds with this Bot, first the one that is meant where nobody named one. */
export const feedsWith = (feeds: readonly BotFeed[], bot: string): OwnFeed[] =>
  feeds.filter((f) => f.bots.includes(bot)).map((f) => ({ ...f, waits: f.asks[bot] ?? 0 })).sort((a, b) => byNeed({ state: a.state, waiting: a.waits }, { state: b.state, waiting: b.waits }));

interface FeedsRead { data?: readonly BotFeed[] | undefined; isError: boolean; error: unknown }

/** The agent refuses its Feeds, as it does where they are switched off. "Too slow" and "too often" say nothing about Feeds. */
export function feedsRefused(q: FeedsRead): boolean {
  const status = isObj(q.error) ? q.error.status : undefined;
  return q.isError && typeof status === 'number' && status >= 400 && status < 500 && status !== 408 && status !== 429;
}

/** What is still known of the Feeds after a read: the last list while an answer was only lost (the next read comes by itself), and
 *  nothing once the agent refuses it. */
export const feedsKnown = (q: FeedsRead): readonly BotFeed[] | null => (feedsRefused(q) ? null : q.data ?? null);
