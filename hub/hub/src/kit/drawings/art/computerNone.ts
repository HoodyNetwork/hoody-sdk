// No computer here: its place is free, as large as the computer.
import type { Art } from '../shapes';

export const artComputerNone: Art = {
  size: [37, 38],
  parts: [
    { tone: 'line', d: '8 0 1 1 12 0 3 1 18 0 3 1 24 0 3 1 30 0 3 1 6 1 2 1 36 1 1 2 4 3 1 1 3 4 1 1 1 6 1 2 36 6 1 3 0 8 1 1 0 12 1 3 36 12 1 3 0 18 1 3 36 18 1 3 0 24 1 3 36 24 1 3 0 30 1 3 33 33 1 1 0 36 1 1 30 36 1 1 1 37 2 1 6 37 3 1 12 37 3 1 18 37 3 1 24 37 3 1' },
    { tone: 'screen', d: '10 15 10 12 9 16 12 10' },
    { tone: 'lit', d: '14 17 2 8 11 20 8 2' },
  ],
};
