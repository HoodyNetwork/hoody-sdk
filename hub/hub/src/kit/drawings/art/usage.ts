// Usage: how much of the computer is in use.
import type { Art } from '../shapes';

export const artUsage: Art = {
  size: [45, 47],
  parts: [
    {
      computer: [5, 0],
      screen: [
        { tone: 'teal', d: '8 8 3 7 12 9 3 6 4 11 3 4' },
        { tone: 'lit', d: '16 4 3 11' },
      ],
      keys: true,
    },
  ],
};
