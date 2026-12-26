// Logs: a window that says line by line what happened.
import type { Art } from '../shapes';

export const artLogs: Art = {
  size: [38, 30],
  parts: [
    { tone: 'light', d: '2 2 5 1' },
    { tone: 'front', d: '1 0 36 1 0 1 2 28 37 1 1 28 2 4 35 26 1 29 1 1' },
    { tone: 'side', d: '4 7 26 16' },
    { tone: 'seam', d: '1 1 36 1 1 2 1 2 3 2 1 2 5 2 1 2 7 2 30 2 2 3 5 1' },
    { tone: 'screen', d: '2 5 34 2 2 7 2 21 24 7 12 3 4 8 20 2 30 10 6 18 4 11 26 5 28 16 2 12 4 17 24 5 14 22 14 6 4 23 10 5' },
    { tone: 'orange', d: '4 19 18 1' },
    { tone: 'lit', d: '4 13 14 1 15 22 2 1' },
  ],
};
