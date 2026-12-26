// Domains: a name in the address bar leads to the website on your computer.
import type { Art } from '../shapes';

export const artDomain: Art = {
  size: [76, 38],
  mirror: true,
  parts: [
    { tone: 'front', d: '1 12 32 12 0 13 34 10' },
    { tone: 'screen', d: '3 16 3 4 9 17 13 2 27 17 3 2' },
    { tone: 'lit', d: '26 15 5 2 26 17 1 4 30 17 1 4 27 19 3 2' },
    {
      computer: [39, 0],
      screen: [
        { tone: 'light', d: '2 4 12 12 14 4 8 2 20 6 2 10 14 8 6 8' },
        { tone: 'seam', d: '2 2 20 2 14 10 6 1 14 12 4 1' },
        { tone: 'lit', d: '4 6 8 8' },
      ],
      keep: true,
    },
  ],
};
