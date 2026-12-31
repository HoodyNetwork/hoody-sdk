// Sample data only: what the finished sample chats said last, as the agent's record answers it: a chat of 400 turns, of which only
// what was asked for comes back. A chat not named here is left to whoever answers it.
import { answers, reply, type FixtureRequest, type FixtureRule } from '@core';
import { resultRoutes } from './result';

const SAID: Readonly<Record<string, string>> = {
  's-claude': 'The release notes are ready. I moved **two breaking changes** to the top, dropped three entries that never shipped, and fixed the link to the migration guide.',
  's-delegate': 'I answered the ticket and linked the page that explains how to reset the token. Nothing else is open in it.',
  'b-orders': 'Four errors yesterday, all of them the same timeout in the upload route between 02:10 and 02:25. It has not come back since.',
  'g-backup': 'Last night\'s backup is complete: 4.2 GB, checked by restoring it into an empty database.',
  // The rich sample chats (ask/fake.chats.json), in the same words. c-failed ended before it said anything.
  'c-done': '`relay get` now works without a network. It keeps every good answer on disk and shows the last one when the server cannot be reached.',
  'c-limit': 'The new package stands and the web app builds with it. 14 of 31 files use it now.',
  'c-failed': '',
  'c-long': 'Three things, the most useful first: a map editor in the browser, groups, and a replay of the last 30 seconds. I would start with the map editor.',
  'c-rooms': 'A table for rooms, one for who is in them, and an index for "my rooms". It runs in 40 ms on a copy with 200,000 rows and can be undone.',
  'c-leak': 'Each job adds a listener for `abort` and never takes it away. After an hour there are about 9,000.',
  'c-theme': 'The docs follow the system now, with a switch in the top bar. Code samples have colors of their own for dark.',
};
const TURNS = 400;
const idOf = (path: string): string => decodeURIComponent(/\/sessions\/([^/]+)\/transcript/.exec(path)?.[1] ?? '');

function record(r: FixtureRequest) {
  const id = idOf(r.path), after = Math.min(Number(r.query.after_turn ?? 0), TURNS), left = TURNS - after;
  return answers.ok({
    session_id: id, after_turn: after, turns_total: TURNS, turns_returned: left, turn_boundaries: Array.from({ length: left }, (_, i) => i),
    messages: Array.from({ length: left }, (_, i) => ({ role: 'assistant', blocks: [{ kind: 'text', text: i === left - 1 ? SAID[id] : `Turn ${after + i + 1}` }] })),
  });
}

export const saidRules: readonly FixtureRule[] = Object.values(resultRoutes).map((route) => reply(route, record, { when: (r) => idOf(r.path) in SAID }));
