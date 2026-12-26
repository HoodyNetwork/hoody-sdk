// Orders: a receipt.
import type { Art } from '../shapes';

export const artReceipt: Art = {
  size: [25, 34],
  parts: [
    { tone: 'line', d: '4 17 17 1' },
    { tone: 'light', d: '0 0 24 1 0 32 22 2' },
    { tone: 'front', d: '0 1 24 16 0 17 4 15 21 17 3 15 4 18 17 14 2 32 2 2 6 32 2 2 10 32 2 2 14 32 2 2 18 32 2 2 22 32 2 2' },
    { tone: 'side', d: '24 1 1 32' },
    { tone: 'seam', d: '4 10 10 1 17 10 4 1 4 13 8 1 17 13 4 1' },
    { tone: 'screen', d: '4 4 8 3 4 20 6 2 15 20 6 2' },
    { tone: 'lit', d: '9 25 7 5 8 26 9 3' },
  ],
};
