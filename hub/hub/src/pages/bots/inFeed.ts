// Which Feeds a Bot is in, out of what its computer's agent lists (GET /feeds of the Bot's own realm). Only what the Bot's page
// says is read here; the Feed's own page reads the whole of it (pages/feed/parse.ts).

import { byNeed } from '../feed/links';

export interface BotFeed {
  id: string;
  name: string;
  /** As the agent says it: `new`, `running`, `paused`, or one this page does not know. */
  state: string;
  bots: readonly string[];
  /** The questions that wait for the person now; 0 while the Feed is not running: nothing is asked then. */
  waits: number;
}

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);

/** GET /feeds. An answer that is no list is an error; a row that cannot be read is left out, so nothing is said of it. */
export function botFeedsOf(raw: unknown): BotFeed[] {
  if (!isObj(raw) || !Array.isArray(raw.feeds)) throw new Error('bots: unreadable feeds');
  return raw.feeds.flatMap((f: unknown): BotFeed[] => {
    if (!isObj(f) || typeof f.id !== 'string' || f.id === '' || typeof f.name !== 'string' || f.name === '' || !Array.isArray(f.bots)) return [];
    const waiting = isObj(f.counts) ? f.counts.waiting : 0;
    return [{
      id: f.id,
      name: f.name,
      state: typeof f.state === 'string' ? f.state : '',
      bots: f.bots.filter((b): b is string => typeof b === 'string'),
      waits: f.state === 'running' && typeof waiting === 'number' && Number.isInteger(waiting) && waiting > 0 ? waiting : 0,
    }];
  });
}

/** The Feeds with this Bot, first the one that is meant where nobody named one. */
export const feedsWith = (feeds: readonly BotFeed[], bot: string): BotFeed[] =>
  feeds.filter((f) => f.bots.includes(bot)).sort((a, b) => byNeed({ state: a.state, waiting: a.waits }, { state: b.state, waiting: b.waits }));

/** What is still known of the Feeds after a read: the last list while an answer was only lost (the next read comes by itself), and
 *  nothing once the agent refuses it, as it does where Feeds are switched off. */
export function feedsKnown(q: { data?: readonly BotFeed[] | undefined; isError: boolean; error: unknown }): readonly BotFeed[] | null {
  const status = isObj(q.error) ? q.error.status : undefined;
  // "Too slow" and "too often" say nothing about Feeds.
  const isRefused = q.isError && typeof status === 'number' && status >= 400 && status < 500 && status !== 408 && status !== 429;
  return isRefused ? null : q.data ?? null;
}
