// The firewall: a shield.
import type { Art } from '../shapes';

export const artShield = {
  size: [26, 29],
  parts: [
    { tone: 'top', d: '0 0 26 2' },
    { tone: 'case', d: '0 2 26 13 1 15 24 2 2 17 22 1 3 18 20 1 4 19 18 1 5 20 16 1 6 21 14 1 7 22 12 1 8 23 10 1 9 24 8 1 10 25 6 1 11 26 4 3' },
    { tone: 'screen', d: '3 3 20 12 4 15 18 2 5 17 16 1 6 18 14 1 7 19 12 1 8 20 10 1 9 21 8 1 10 22 6 1 11 23 4 1' },
    { tone: 'lit', d: '18 8 2 2 17 9 1 4 16 10 1 4 18 10 1 1 7 12 2 2 15 12 1 4 9 13 1 3 14 13 1 4 8 14 1 1 10 14 1 3 11 15 1 3 13 15 1 3 12 16 1 2' },
  ],
} satisfies Art; // its parts keep their own type, so another drawing can place them
