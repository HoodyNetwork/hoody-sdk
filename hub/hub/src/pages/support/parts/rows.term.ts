// Box heights in a terminal, where every row counts (an 80x24 screen leaves the thread 22 rows for the messages, the
// reply box and what a send says).
// - The reply box is two rows until it has the focus or holds text, then four (two, not one: a one-row field is a
//   single-line input, another control, and the focus would be lost as it grows).
// - New ticket's Message box starts at three rows and grows with its lines, up to the rows the screen gives it, so a
//   refusal under it and the plain-text warning stay on the drawer's first screen.
import type * as Web from './rows';

export const replyRows: typeof Web.replyRows = ({ focused, empty }) => (focused || !empty ? 4 : 2);

const MESSAGE_MIN_ROWS = 3;
export const messageBoxRows: typeof Web.messageBoxRows = (rows, body) => Math.min(rows, Math.max(MESSAGE_MIN_ROWS, body.split('\n').length + 1));
