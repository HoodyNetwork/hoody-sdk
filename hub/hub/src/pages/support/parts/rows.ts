// How tall the reply box and New ticket's Message box are. The reply box is two rows until somebody writes in it, so a short
// ticket shows whole above it, on a phone too. Message starts at the rows it is given and grows with its lines. The terminal
// sibling (rows.term.ts) has its own numbers.

const REPLY_IDLE = 2;
const REPLY_OPEN = 4;
const MESSAGE_MOST = 14;

/** The reply box's rows. */
export function replyRows({ focused, empty }: { focused: boolean; empty: boolean }): number {
  return focused || !empty ? REPLY_OPEN : REPLY_IDLE;
}

/** New ticket's Message rows: at least `rows`, more as lines are added. */
export function messageBoxRows(rows: number, body: string): number {
  return Math.max(rows, Math.min(MESSAGE_MOST, body.split('\n').length + 1));
}
