// Second Brain: glasses, the books it keeps in its head, and the page with the mark in it, found again.
import { ARM, WORKER, type Art } from '../shapes';

export const artSecondBrain: Art = {
  size: [48, 48],
  bright: true,
  parts: [
    { at: [0, 9], of: WORKER },
    { at: [0, 9], of: ARM },
    { tone: 'lit', d: '14 26 4 5 23 26 4 5' },
    { tone: 'pale', d: '12 24 8 1 12 33 8 1 12 24 1 10 19 24 1 10 21 24 8 1 21 33 8 1 21 24 1 10 28 24 1 10 20 27 1 1' },
    { tone: 'case', d: '11 11 23 5 16 2 16 4' },
    { tone: 'orange', d: '14 6 20 5' },
    { tone: 'pale', d: '13 12 21 3 14 7 18 3 18 3 14 2' },
    { tone: 'case', d: '29 24 18 19' },
    { tone: 'paper', d: '31 25 15 17' },
    { tone: 'line', d: '33 28 7 1 33 31 7 1 33 34 5 1 33 37 6 1' },
    { tone: 'orange', d: '41 22 4 13 41 35 1 2 44 35 1 2', once: 'lift' },
    { tone: 'screen', d: '42 25 2 2', once: 'lift' },
    { tone: 'pale', d: '27 36 4 4' },
  ],
};
