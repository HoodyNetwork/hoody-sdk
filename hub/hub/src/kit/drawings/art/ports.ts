// Ports: three sockets, a cable is in one of them.
import type { Art } from '../shapes';

export const artPorts: Art = {
  size: [56, 28],
  parts: [
    { tone: 'light', d: '1 0 54 2' },
    { tone: 'front', d: '0 1 1 16 55 1 1 16 1 2 54 14' },
    { tone: 'side', d: '1 16 54 2' },
    { tone: 'seam', d: '4 4 8 8 17 4 8 8 30 4 8 8 43 4 8 8 5 13 6 1 31 13 6 1 44 13 6 1' },
    { tone: 'screen', d: '5 5 6 6 18 5 6 1 31 5 6 6 44 5 6 6' },
    { tone: 'lit', d: '18 6 6 9 20 15 2 9 22 22 22 2 42 24 2 4' },
  ],
};
