// softBreaks in the terminal: the text as it is. A terminal line has no soft break points, and a plain string keeps the cut
// with "…" its cell gives it (cells.term.tsx CellLines).
import type * as Web from './softBreaks';

export const softBreaks: typeof Web.softBreaks = (text) => text;
