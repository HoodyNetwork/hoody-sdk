// Board, first visit: a terminal and a website side by side, and room for one more.
import type { Art } from '../shapes';

export const artBoard: Art = {
  size: [49, 34],
  parts: [
    { tone: 'line', d: '27 13 12 1' },
    { tone: 'pale', d: '25 7 17 6 25 13 2 3 39 13 3 3 27 14 12 2' },
    { tone: 'top', d: '3 0 45 3 2 1 1 2 1 2 1 1' },
    { tone: 'case', d: '48 0 1 31 47 1 1 31 46 2 1 31 0 3 25 31 25 3 21 4 44 7 2 27 25 18 19 16' },
    { tone: 'screen', d: '2 5 20 27 23 5 21 2 23 7 2 11 42 7 2 11 27 9 8 2 25 16 17 2 23 19 21 13' },
    { tone: 'teal', d: '36 21 3 9 31 24 3 6 26 27 3 3' },
    { tone: 'lit', d: '5 8 2 2 7 10 2 2 5 12 2 2' },
  ],
};
