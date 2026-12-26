// Vault, empty: a value nobody can read goes into the safe.
import type { Art } from '../shapes';

export const artVault: Art = {
  size: [72, 34],
  mirror: true,
  parts: [
    { tone: 'pale', d: '1 11 27 13 0 12 29 11' },
    { tone: 'screen', d: '4 16 3 3 10 16 3 3 16 16 3 3 22 16 3 3' },
    { tone: 'line', d: '31 17 2 1 35 17 2 1 37 15 1 5 38 16 1 3 39 17 1 1' },
    { tone: 'top', d: '45 0 27 1 44 1 27 1 43 2 27 1' },
    { tone: 'case', d: '42 3 27 28 69 2 1 28 70 1 1 28 71 0 1 28 44 31 5 2 62 31 5 2' },
    { tone: 'screen', d: '46 6 19 22 45 7 21 20' },
    { tone: 'lit', d: '53 10 5 2 52 11 2 5 57 11 2 5 51 16 9 7' },
    { tone: 'screen', d: '55 18 1 3' },
    { tone: 'top', d: '41 8 3 5 41 21 3 5' },
  ],
};
