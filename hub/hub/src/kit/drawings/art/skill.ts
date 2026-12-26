// Skills: the Bot reads what it learns.
import { SMALL_BOT, type Art } from '../shapes';

export const artSkill: Art = {
  size: [53, 22],
  parts: [
    { tone: 'line', d: '30 4 8 7 0 21 3 1 6 21 3 1 12 21 3 1 18 21 3 1 24 21 3 1 30 21 3 1 36 21 3 1 42 21 3 1 48 21 3 1' },
    { tone: 'pale', d: '28 1 25 3 28 4 2 13 38 4 15 13 30 5 8 2 30 8 8 2 35 10 3 7 30 11 5 6 1 14 4 3' },
    { tone: 'case', d: '40 0 1 18 2 10 26 2 2 12 2 2' },
    { at: [5, 1], of: SMALL_BOT, own: 'lit' },
    { tone: 'screen', d: '44 4 6 8 43 5 8 6' },
    { tone: 'lit', d: '45 6 4 4' },
  ],
};
