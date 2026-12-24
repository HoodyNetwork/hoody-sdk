// A column's floor on the web: the widest of its texts over the loaded listings, never below `least`. The table fits
// its columns on their floors and squeezes a 'fit' column back toward its floor, so a floor under the widest text cut
// it ("$228 for 30 d…", "256 GB DDR4 E…") once the Bandwidth column came in; with this floor the column keeps its
// words and a lower-priority column gives way instead. The terminal draws widestFloor.term.ts.
import { type CellType, type DrawnType, fitWidth } from '@kit';

/** The widest of `texts` in the type the cell draws them in (`type`, e.g. 'strong' for a semibold price; `drawn`, the
 *  look's type from useDrawnType, so a look with larger text gets a floor its words fit; `tabular`, the cell draws
 *  tabular figures: an end-aligned column, a MarkCell), never below `least`. */
export const widestFloor = (texts: readonly string[], least: number, opts: { mono?: boolean; type?: CellType; drawn?: DrawnType; tabular?: boolean } = {}): number => Math.max(least, fitWidth(texts, opts));

/** The processor column's floor on the web: `least` (the column is sized to its longest model by the table itself).
 *  The terminal draws widestFloor.term.ts. */
export const modelFloor = (_texts: readonly string[], least: number): number => least;
