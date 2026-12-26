// Loops: the same work again and again, by the clock.
import type { Art } from '../shapes';

export const artLoop: Art = {
  size: [29, 34],
  parts: [
    { tone: 'case', d: '10 3 10 5 8 4 3 5 6 5 2 6 5 6 1 8 4 7 1 17 3 8 1 16 18 8 2 1 2 9 1 15 8 9 1 1 21 10 6 1 1 11 1 13 6 11 1 1 22 11 6 1 23 12 5 2 0 13 1 9 28 13 1 9 24 14 4 10 5 21 1 3 23 21 3 6 6 23 1 1 22 23 2 6 21 24 2 6 26 24 1 2 8 25 1 3 20 25 1 6 9 26 2 6 18 26 2 5 11 27 8 5 24 27 1 1' },
    { tone: 'screen', d: '10 13 8 8' },
    { tone: 'lit', d: '18 0 1 7 19 1 2 5 21 2 2 3 23 3 1 1 13 14 2 4 15 16 2 2 9 27 1 7 7 28 2 5 5 29 2 3 4 30 1 1' },
  ],
};
