// The terminal draws the list and the detail side by side from the kit's both-panes width (termBreaks BOTH_PANES_COLS,
// 96 columns of their own width; onepane.term.test.tsx holds the two equal). A terminal width counts 8 px a cell
// (useElementWidth), so the mail page's line is that many columns, not the web's 845 px.
import type * as Web from './onePane';

const BOTH_PANES_COLS = 96;
const CELL_PX = 8;

export const ONE_PANE_MAX_PX: typeof Web.ONE_PANE_MAX_PX = BOTH_PANES_COLS * CELL_PX - 1;
