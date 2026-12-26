// No connection: the cable is out.
import type { Art } from '../shapes';

export const artCable: Art = {
  size: [70, 26],
  parts: [
    { tone: 'light', d: '7 4 18 2 45 4 18 2' },
    { tone: 'front', d: '6 5 1 16 25 5 1 16 44 5 1 16 63 5 1 16 7 6 18 14 45 6 18 14' },
    { tone: 'side', d: '7 20 18 2 45 20 18 2' },
    { tone: 'seam', d: '26 8 6 3 44 8 3 3 11 10 1 6 14 10 1 6 17 10 1 6 0 12 6 2 64 12 6 2 26 15 6 3 44 15 3 3' },
    { tone: 'orange', d: '35 0 2 5 39 2 2 4 55 12 4 2 39 20 2 4 35 21 2 5' },
  ],
};
