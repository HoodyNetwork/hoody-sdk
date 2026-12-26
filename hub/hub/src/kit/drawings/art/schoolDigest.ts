// School and Club Digest: a graduate's cap, and a letter that comes out of its envelope.
import { ARM, WORKER, type Art } from '../shapes';

export const artSchoolDigest: Art = {
  size: [48, 48],
  bright: true,
  parts: [
    { at: [0, 9], of: WORKER },
    { at: [0, 9], of: ARM },
    { tone: 'lit', d: '14 26 4 6 23 26 4 6' },
    { tone: 'case', d: '19 4 9 1 14 5 19 1 9 6 29 1 5 7 37 2 9 9 29 1 14 10 19 6' },
    { tone: 'top', d: '19 4 9 1 14 5 5 1 9 6 5 1 5 7 4 1' },
    { tone: 'screen', d: '15 11 17 1' },
    { tone: 'teal', d: '23 6 2 1 25 7 12 1 37 7 2 8 36 15 4 4' },
    { tone: 'case', d: '31 20 15 14', once: 'lift' },
    { tone: 'paper', d: '32 21 13 13', once: 'lift' },
    { tone: 'line', d: '34 23 9 1 34 25 9 1', once: 'lift' },
    { tone: 'case', d: '29 27 18 14' },
    { tone: 'teal', d: '30 28 16 12' },
    { tone: 'screen', d: '30 28 1 1 31 29 2 1 33 30 1 1 34 31 1 1 35 32 2 1 37 33 2 1 39 32 2 1 41 31 1 1 42 30 1 1 43 29 2 1 45 28 1 1' },
    { tone: 'pale', d: '27 34 4 4' },
  ],
};
