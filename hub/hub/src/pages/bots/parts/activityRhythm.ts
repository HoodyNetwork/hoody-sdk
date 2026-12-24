// The thread's reading rhythm (the web Activity tab's reading presentation, ActivityLog `reading`): the space above a row
// comes from what it is to the row shown before it, never from the row alone. More space between turns than within one:
// - `turn`: a message (the person's, the Bot's, another Bot's) starts a turn of its own, also after a message from the same
//   sender; so does a task row right after the person's message (the person did not write it);
// - `attach`: a task row right after a Bot's message belongs to that message;
// - `seq`: a task row after a task row, one of a sequence;
// - `group`: a chat app's row after a chat app's row (the rows of one delivery);
// - `first`: the first row shown has no space above it.
// The rows are the ones shown (after Hide task updates), in their order. pane.module.css gives each relation its token.
import type { LogRow } from '../data';

export type RowSpace = 'first' | 'turn' | 'attach' | 'seq' | 'group';

/** Who a row is by, for the rhythm: the person, a Bot (its messages and another Bot's in an exchange), or a task row. */
export type RowAuthor = 'person' | 'bot' | 'task';

export function authorOf(row: Pick<LogRow, 'kind' | 'peer'>): RowAuthor {
  if (row.kind === 'user') return row.peer ? 'bot' : 'person';
  return row.kind === 'bot' ? 'bot' : 'task';
}

/** The space above `row`, shown right after `prev` (undefined: the first row shown). */
export function spaceOf(prev: Pick<LogRow, 'kind' | 'peer'> | undefined, row: Pick<LogRow, 'kind' | 'peer'>): RowSpace {
  if (!prev) return 'first';
  const by = authorOf(row);
  if (by !== 'task') return 'turn';
  const before = authorOf(prev);
  if (before === 'person') return 'turn';
  if (before === 'bot') return 'attach';
  return row.kind === 'channel' && prev.kind === 'channel' ? 'group' : 'seq';
}

/** What ends the thread shown, for the space above what comes after it (the reply being written, the working row, the
 *  waiting card): the person's message (they start a turn of their own) or anything else (they belong to it); null: no row. */
export function lastAuthor(rows: readonly Pick<LogRow, 'kind' | 'peer'>[] | undefined): 'person' | 'bot' | null {
  const last = rows?.[rows.length - 1];
  if (!last) return null;
  return authorOf(last) === 'person' ? 'person' : 'bot';
}
