// What the Bare metal comparison table does on the web: the price header names the catalogue's common term ("From · 30 days") so a row on that term shows its amount alone,
// and the spare width is shared among the hardware columns instead of going to Disk alone. The terminal keeps its own
// table (tableHost.term.ts): its rows say the term, and a 120-column screen has no spare to share.
import { type RefObject, useMemo } from 'react';
import { type DrawnType, useDrawnType, useFontsReady } from '@kit';

/** The price column's header names the common term, and a cell on that term shows its amount alone (View.tsx, the
 *  price column; words.ts priceLead and priceShown). */
export const TERM_IN_HEADER: boolean = true;

/** Location, RAM, Disk and Delivery take the spare width (2 : 2 : 2 : 1) once every column has its words; off: Disk
 *  alone takes it and the others fit their text. */
export const SHARED_SPARE: boolean = true;

/** The specs say their short words ("Cores" over "16 / 32", "128 GB" without its kind, a long disks line as its total)
 *  so that all of them stand beside the price. Never on the web: it has the width, and wraps a long disks line. */
export function useShortSpecs(_pane: RefObject<HTMLElement | null>): boolean {
  return false;
}

/** What the page's own column floors are measured in: the type the look draws (useDrawnType), and whether the web
 *  fonts are in (useFontsReady). The object changes with either, so a floor that depends on it is measured again
 *  when the table's own 'fit' widths are. */
export interface TableFace {
  drawn: DrawnType;
  fontsReady: boolean;
}

export function useTableFace(): TableFace {
  const drawn = useDrawnType();
  const fontsReady = useFontsReady();
  return useMemo(() => ({ drawn, fontsReady }), [drawn, fontsReady]);
}
