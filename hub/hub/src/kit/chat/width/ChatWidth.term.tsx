// The width of a chat in the terminal: nothing to drag and no button. The text there stops at a line length of its own (READ_MAX in
// agent/SessionView.term.tsx) and the window's columns are the terminal's.
import type * as Web from './ChatWidth';

export const ChatEdges: typeof Web.ChatEdges = () => null as never;
export const ChatWidthButton: typeof Web.ChatWidthButton = () => null as never;
