// A column's floor in the terminal: `least` alone. A floor measured in the web's font would hold cells the terminal's
// words never use and push a column off a 120-column screen; the terminal table sizes its columns by their characters.
import type * as Web from './widestFloor';

export const widestFloor: typeof Web.widestFloor = (_texts, least) => least;
