// Hooks: something happens, and a command runs.
import type { Art } from '../shapes';

export const artHook: Art = {
  size: [49, 24],
  mirror: true,
  parts: [
    { tone: 'screen', d: '7 3 6 9 13 3 3 3 6 4 6 10 5 5 4 11 4 6 3 12 13 6 1 1 3 7 2 13 2 8 12 3 1 9 2 4 0 10 1 3 9 14 1 1 2 15 2 6 7 16 1 1 1 17 1 4 5 18 1 1' },
    { tone: 'lit', d: '8 4 2 9 10 4 3 2 13 4 2 1 7 5 2 9 6 6 2 9 10 6 2 1 5 7 1 5 10 7 1 1 4 8 1 4 3 9 9 2 12 9 1 1 2 10 9 2 1 11 1 1 10 12 1 1 5 13 2 3 4 14 2 3 3 16 2 2 2 18 2 1 2 19 1 1' },
    {
      at: [21, 0],
      keep: true,
      of: [
        { tone: 'light', d: '2 2 5 1' },
        { tone: 'front', d: '1 0 26 1 0 1 2 22 27 1 1 22 2 4 25 20 1 23 1 1' },
        { tone: 'seam', d: '1 1 26 1 1 2 1 2 3 2 1 2 5 2 1 2 7 2 20 2 2 3 5 1' },
        { tone: 'screen', d: '2 5 24 17' },
        { tone: 'lit', d: '4 8 2 2 6 10 2 2 4 12 2 2 10 14 8 2' },
      ],
    },
  ],
};
