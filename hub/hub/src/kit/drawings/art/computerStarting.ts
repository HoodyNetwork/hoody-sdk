// A computer that starts: three lights on its screen take turns.
import type { Art } from '../shapes';

export const artComputerStarting: Art = {
  size: [45, 47],
  parts: [
    {
      computer: [5, 0],
      screen: [
        { tone: 'lit', d: '4 8 3 3', move: 'turn1' },
        { tone: 'lit', d: '10 8 3 3', move: 'turn2' },
        { tone: 'lit', d: '16 8 3 3', move: 'turn3' },
      ],
      keys: true,
    },
  ],
};
