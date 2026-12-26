// VMs: a whole computer inside your computer.
import type { Art } from '../shapes';

export const artVm: Art = {
  size: [45, 47],
  parts: [
    {
      computer: [5, 0],
      screen: [
        { tone: 'light', d: '7 2 10 1 6 3 1 8 17 3 1 8 7 9 10 3' },
        { tone: 'side', d: '8 12 8 2' },
        { tone: 'lit', d: '9 4 1 1 10 5 1 1 9 6 1 1 12 7 3 1 8 10 2 1' },
      ],
      keys: true,
    },
  ],
};
