// A computer that stopped by itself: its screen says so, its lamp is not lit. (One that somebody turned off sleeps:
// computerOff.)
import type { Art } from '../shapes';

export const artComputerDown: Art = {
  size: [45, 47],
  parts: [
    {
      computer: [5, 0],
      screen: [
        { tone: 'coral', d: '4 3 2 2 8 3 2 2 6 5 2 2 4 7 2 2 8 7 2 2 14 3 2 2 18 3 2 2 16 5 2 2 14 7 2 2 18 7 2 2 8 12 8 2 6 14 2 2 16 14 2 2' },
      ],
      off: true,
      keys: true,
    },
  ],
};
