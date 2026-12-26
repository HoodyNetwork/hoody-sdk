// Tunnels: your own computer and the Hoody computer show the same page, one cable joins them.
import type { Art } from '../shapes';

export const artTunnel: Art = {
  size: [92, 38],
  mirror: true,
  parts: [
    { tone: 'light', d: '4 11 28 23 0 33 36 1' },
    { tone: 'front', d: '3 12 30 5 3 17 4 14 31 17 2 14 30 29 2 3 7 30 23 2 4 31 3 1 0 34 36 1' },
    { tone: 'side', d: '4 32 28 1 1 35 34 1' },
    { tone: 'seam', d: '7 15 22 2 18 20 9 1 18 22 9 1 18 24 5 1 14 33 8 1' },
    { tone: 'top', d: '36 29 3 1' },
    { tone: 'case', d: '36 30 3 4' },
    { tone: 'screen', d: '6 13 24 2 5 14 2 15 30 14 1 15 29 15 1 15 7 28 22 2 6 29 1 1' },
    { tone: 'lit', d: '9 19 7 7 39 31 4 2 54 31 1 4 42 33 2 2 53 33 1 4 43 35 10 2' },
    {
      computer: [55, 0],
      screen: [
        { tone: 'light', d: '2 4 12 12 14 4 8 2 20 6 2 10 14 8 6 8' },
        { tone: 'seam', d: '2 2 20 2 14 10 6 1 14 12 4 1' },
        { tone: 'lit', d: '4 6 8 8' },
      ],
      keep: true,
    },
  ],
};
