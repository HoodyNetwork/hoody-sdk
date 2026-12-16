// Focus back to the page, in the terminal: nothing to do here. The terminal shell owns where focus goes (its keymap
// and focus control, src/term/shell), and a terminal page has no DOM title or #hub-main to focus.
import type * as Web from './focusPage';

/** Leaves focus placement to the terminal focus manager. */
export const focusPage: typeof Web.focusPage = () => {};
