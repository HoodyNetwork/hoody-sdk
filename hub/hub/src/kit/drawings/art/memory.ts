// Memory: the Bot remembers.
import { SMALL_BOT, type Art } from '../shapes';

export const artMemory: Art = {
  size: [58, 31],
  parts: [
    { tone: 'line', d: '0 30 3 1 6 30 3 1 12 30 3 1 18 30 3 1 24 30 3 1 30 30 3 1 36 30 3 1 42 30 3 1 48 30 3 1 54 30 3 1' },
    { tone: 'seam', d: '45 5 8 5' },
    { tone: 'pale', d: '34 0 11 16 45 0 11 5 33 1 1 14 56 1 1 14 32 2 1 12 57 2 1 12 53 5 3 11 45 6 8 1 45 8 8 1 50 9 3 7 45 10 5 6 29 15 3 3 27 19 2 2 23 22 4 3 0 23 4 3' },
    { tone: 'case', d: '23 18 3 2 1 19 2 4 3 19 1 2 24 20 2 2' },
    { at: [4, 10], of: SMALL_BOT, own: 'lit' },
    { tone: 'lit', d: '36 4 7 7' },
  ],
};
