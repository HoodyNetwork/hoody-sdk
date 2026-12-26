// A realm with nothing in it yet, beside one that holds a computer.
import { SCREEN_H, type Art, type Part } from '../shapes';

/** A realm: a page with its name on top, and room for its colour before the name. */
const REALM: readonly Part[] = [
  { tone: 'side', d: '1 0 44 44 0 1 46 42' },
  { tone: 'light', d: '3 2 40 40 2 3 42 38' },
  { tone: 'seam', d: '10 5 14 1' },
];

export const artRealms: Art = {
  size: [96, 44],
  parts: [
    { at: [0, 0], of: REALM },
    { computer: [5, 5], screen: SCREEN_H },
    { at: [50, 0], of: REALM },
    { tone: 'teal', d: '54 4 4 3' },
    { tone: 'line', d: '60 12 2 1 63 12 2 1 66 12 2 1 69 12 2 1 72 12 2 1 75 12 2 1 78 12 2 1 81 12 2 1 84 12 2 1 60 36 2 1 63 36 2 1 66 36 2 1 69 36 2 1 72 36 2 1 75 36 2 1 78 36 2 1 81 36 2 1 84 36 2 1' },
    { tone: 'line', d: '59 13 1 2 59 16 1 2 59 19 1 2 59 22 1 2 59 25 1 2 59 28 1 2 59 31 1 2 59 34 1 2 87 13 1 2 87 16 1 2 87 19 1 2 87 22 1 2 87 25 1 2 87 28 1 2 87 31 1 2 87 34 1 2' },
    { tone: 'screen', d: '69 19 9 11 68 20 11 9' },
    { tone: 'lit', d: '4 4 4 3 73 21 1 7 70 24 7 1' },
  ],
};
