// The terminal's copy of tiles.ts: no tiles. The Icons view is drawn as rows there, with room for the whole name, so a
// row keeps the list's name cell (its small icon, the name cut only at the column's end, and its note) and takes no
// large icon.
import type * as Web from './tiles';

export const TILES_DRAWN: typeof Web.TILES_DRAWN = false;
