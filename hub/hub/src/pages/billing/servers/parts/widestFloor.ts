// A column's floor on the web: the widest of its texts over the loaded listings, never below `least`. The table fits
// its columns on their floors and squeezes a 'fit' column back toward its floor, so a floor under the widest text cut
// it ("$228 for 30 d…", "256 GB DDR4 E…") once the Bandwidth column came in; with this floor the column keeps its
// words and a lower-priority column gives way instead. The terminal draws widestFloor.term.ts.
import { fitWidth } from '@kit';

export const widestFloor = (texts: readonly string[], least: number, opts: { mono?: boolean } = {}): number => Math.max(least, fitWidth(texts, { mono: opts.mono }));
