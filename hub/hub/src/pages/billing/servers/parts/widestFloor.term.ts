// A column's floor in the terminal: `least` alone. A floor measured in the web's font would hold cells the terminal's
// words never use and push a column off a 120-column screen; the terminal table sizes its columns by their characters.
import type * as Web from './widestFloor';

export const widestFloor: typeof Web.widestFloor = (_texts, least) => least;

// The processor names the row, so in the terminal its floor is its longest model in cells (8 px each): a scrollbar
// beside the table then takes its cell from a column that can give way, never the model's last letter
// ("Intel Xeon Gold 622…").
export const modelFloor: typeof Web.modelFloor = (texts, least) => Math.max(least, ...texts.map((x) => [...x].length * 8));
