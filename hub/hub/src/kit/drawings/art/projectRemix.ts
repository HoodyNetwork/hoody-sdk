// Project Remix: a tinkerer with goggles. Low in one hand the project as it was, high in the other its copy, one part new.
import { WORKER, type Art } from '../shapes';

export const artProjectRemix: Art = {
  size: [48, 48],
  bright: true,
  parts: [
    { at: [0, 9], of: WORKER },
    { tone: 'lit', d: '16 26 4 6 25 26 4 6' },
    { tone: 'case', d: '10 15 26 2' },
    { tone: 'screen', d: '12 11 8 8 11 12 10 6 22 11 8 8 21 12 10 6' },
    { tone: 'teal', d: '13 12 6 6 23 12 6 6' },
    { tone: 'paper', d: '14 13 2 1 14 14 1 1 24 13 2 1 24 14 1 1' },
    { tone: 'case', d: '6 29 3 2 5 30 3 3 0 34 13 13' },
    { tone: 'pale', d: '4 32 5 3' },
    { tone: 'screen', d: '1 35 11 11' },
    { tone: 'line', d: '2 36 4 4 7 36 4 4 2 41 4 4 7 41 4 4' },
    { tone: 'case', d: 'M36 27H40V26H41V22H44V28H43V29H42V30H36Z' },
    { tone: 'pale', d: '40 16 5 1 39 17 7 4 40 21 5 1' },
    { tone: 'case', d: '35 3 13 13' },
    { tone: 'screen', d: '36 4 11 11 41 1 7 7' },
    { tone: 'line', d: '37 5 4 4 37 10 4 4 42 10 4 4' },
    { tone: 'teal', d: '42 2 5 5', once: 'tick2' },
  ],
};
