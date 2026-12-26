// Morning Brief: the sun comes up behind it, and it is there already, with the paper and a cup.
import { WORKER, type Art } from '../shapes';

export const artMorningBrief: Art = {
  size: [48, 48],
  bright: true,
  parts: [
    { tone: 'yellow', d: '18 8 11 2 16 10 15 2 15 12 17 6 22 1 3 4 11 5 3 3 33 5 3 3', once: 'rise' },
    { at: [0, 9], of: WORKER },
    { tone: 'lit', d: '15 27 4 4 24 27 4 4' },
    { tone: 'case', d: '6 29 3 2 5 30 3 3 0 29 12 16' },
    { tone: 'paper', d: '1 30 10 14' },
    { tone: 'screen', d: '2 32 8 2' },
    { tone: 'line', d: '2 36 8 1 2 38 8 1 2 40 5 1' },
    { tone: 'pale', d: '7 33 5 4' },
    { tone: 'case', d: '36 30 3 3 38 27 8 1' },
    { tone: 'pale', d: '38 28 7 9 45 29 2 1 46 30 1 4 45 34 2 1' },
    { tone: 'line', d: '40 22 1 3 42 20 1 3 41 24 1 1' },
  ],
};
