// A computer that is off: its screen is dark, its lamp is not lit, and it sleeps.
import type { Art } from '../shapes';

export const artComputerOff: Art = {
  size: [55, 58],
  parts: [
    { tone: 'line', d: '50 0 5 1 53 1 1 1 52 2 1 1 51 3 1 2 50 4 5 1 44 5 4 1 46 6 1 1 45 7 1 2 44 8 4 1' },
    {
      computer: [5, 11],
      screen: [
        { tone: 'case', d: '3 2 7 1 2 3 3 2 5 3 2 1' },
      ],
      off: true,
      keys: true,
    },
  ],
};
