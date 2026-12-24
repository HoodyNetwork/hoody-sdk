// The terminal's Bare metal table keeps its price words on each row ("$29.90 for 30 days" under "From") and its own
// column sizing: Disk takes the spare, the others fit their characters (the web draws tableHost.ts). A terminal loads
// no web fonts: its floors are measured once, in the type useDrawnType gives off a web page.
import { useMemo } from 'react';
import { useContainerNarrow, useDrawnType } from '@kit';
import type * as Web from './tableHost';

export const TERM_IN_HEADER: typeof Web.TERM_IN_HEADER = false;

export const SHARED_SPARE: typeof Web.SHARED_SPARE = false;

/** The pane (px, 8 to a cell) from which every spec stands beside the price in its whole words: 126 cells. */
const WHOLE_SPECS_FROM = 1008;
/** Short words in any narrower pane. At 120x40 the pane has about 92 cells: processor, cores, place, memory, one disk
 *  group and "$129.90 for 30 days" fit it, and with whole words the cores and the disks gave way to a price with cents. */
export const useShortSpecs: typeof Web.useShortSpecs = (pane) => useContainerNarrow(WHOLE_SPECS_FROM, pane);

export const useTableFace: typeof Web.useTableFace = () => {
  const drawn = useDrawnType();
  return useMemo(() => ({ drawn, fontsReady: true }), [drawn]);
};
