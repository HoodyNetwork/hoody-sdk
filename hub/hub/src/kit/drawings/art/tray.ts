// The inbox is empty: all of it is read.
import type { Art } from '../shapes';

export const artTray: Art = {
  size: [38, 30],
  parts: [
    { tone: 'front', d: '12 20 14 3' },
    { tone: 'top', d: '0 14 38 1' },
    { tone: 'case', d: '0 15 12 15 12 15 26 5 26 20 12 10 12 23 14 7' },
    { tone: 'screen', d: '2 16 34 2 2 18 9 2 27 18 9 2' },
    { tone: 'lit', d: '25 0 2 2 24 1 2 2 23 2 2 2 22 3 2 2 13 4 2 2 21 4 2 2 15 5 1 3 20 5 2 2 14 6 3 1 19 6 2 2 16 7 4 2 17 9 2 1' },
  ],
};
