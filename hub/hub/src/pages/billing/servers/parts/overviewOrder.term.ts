// In the terminal the list comes first and "why a whole machine" with the instant footnote after it: above the list
// they take eleven rows, and a short terminal (80x24, 100x30) then showed no machine on its first screen.
import type * as Web from './overviewOrder';

export const OVERVIEW_FIRST: typeof Web.OVERVIEW_FIRST = false;

// The price note already has a row. Share it even on a miss, since the table fills its pane.
export const REQUEST_SLOT: typeof Web.REQUEST_SLOT = 'toolbar';
