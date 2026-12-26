// Notifications: the bell is quiet.
import type { Art } from '../shapes';

export const artBell: Art = {
  size: [25, 32],
  parts: [
    { tone: 'pale', d: '11 27 3 5 10 28 5 3' },
    { tone: 'top', d: '10 0 5 3 5 7 2 12' },
    { tone: 'case', d: '9 3 7 24 7 4 11 23 6 5 13 2 5 6 15 1 18 7 2 20 4 8 1 19 20 8 1 19 3 11 1 16 21 11 1 16 5 19 2 8 0 24 25 3' },
    { tone: 'lit', d: '18 11 2 2 17 12 1 3 16 13 1 4 18 13 1 1 7 14 2 2 15 14 1 4 9 15 1 3 8 16 1 1 10 16 1 3 14 16 1 3 11 17 1 3 13 17 1 3 12 18 1 2' },
  ],
};
