// Rules: a sheet with what is allowed.
import type { Art } from '../shapes';

export const artRules: Art = {
  size: [27, 34],
  parts: [
    { tone: 'light', d: '0 0 26 1' },
    { tone: 'front', d: '0 1 26 31' },
    { tone: 'side', d: '26 1 1 32 1 32 16 1' },
    { tone: 'seam', d: '10 6 12 1 10 13 9 1 10 20 12 1' },
    { tone: 'screen', d: '4 5 3 3 4 12 3 3 4 19 3 3 19 25 6 7 18 26 1 5' },
    { tone: 'lit', d: '19 23 5 2 17 24 1 9 18 24 1 2 24 24 2 2 16 26 1 5 23 26 1 1 25 26 2 5 22 27 1 2 19 28 1 1 20 29 2 1 20 30 1 1 18 31 1 2 24 31 2 2 19 32 5 2' },
  ],
};
