// Connections: a plug and its socket.
import type { Art } from '../shapes';

export const artPlug: Art = {
  size: [64, 18],
  parts: [
    { tone: 'line', d: '34 5 2 1 34 12 2 1' },
    { tone: 'light', d: '7 0 18 2 39 0 18 2' },
    { tone: 'front', d: '6 1 1 16 25 1 1 16 38 1 1 16 57 1 1 16 7 2 18 14 39 2 18 14' },
    { tone: 'side', d: '7 16 18 2 39 16 18 2' },
    { tone: 'seam', d: '26 4 6 3 38 4 3 3 11 6 1 6 14 6 1 6 17 6 1 6 0 8 6 2 26 11 6 3 38 11 3 3' },
    { tone: 'lit', d: '49 8 4 2 58 8 6 2' },
  ],
};
