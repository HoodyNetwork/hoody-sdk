// A Bot's helpers: the Bot in front, three smaller ones beside it, each busy with its own piece. One writes a sheet, one
// builds with blocks, one looks something up.
import { BOT, SMALL_BOT, type Art } from '../shapes';

export const artHelpers: Art = {
  size: [160, 44],
  parts: [
    { at: [0, 5], of: BOT },
    { at: [53, 20], of: SMALL_BOT, own: 'orange' },
    {
      at: [50, 20],
      of: [
        { tone: 'case', d: '1 9 2 3' },
        { tone: 'pale', d: '0 12 3 3 26 0 9 13 22 9 3 3' },
        { tone: 'screen', d: '28 2 5 1 28 4 5 1 28 6 2 1' },
        { tone: 'orange', d: '24 10 2 1 25 9 2 1 26 8 2 1 27 7 2 1' },
      ],
    },
    { at: [90, 20], of: SMALL_BOT, own: 'teal' },
    {
      at: [87, 9],
      of: [
        { tone: 'case', d: '1 20 2 3 22 15 3 2 23 9 2 6 26 3 8 7 26 17 8 7 26 24 8 7' },
        { tone: 'pale', d: '0 23 3 3 23 6 3 3' },
        { tone: 'top', d: '26 3 8 1 26 17 8 1 26 24 8 1' },
        { tone: 'teal', d: '28 5 4 3 28 19 4 3 28 26 4 3' },
      ],
    },
    { at: [127, 20], of: SMALL_BOT, own: 'blue' },
    {
      at: [124, 10],
      of: [
        { tone: 'case', d: '1 19 2 3 22 16 2 2 28 0 5 1 26 1 9 1 25 2 11 1 25 3 11 5 25 8 11 1 26 9 9 1 28 10 5 1' },
        { tone: 'pale', d: '28 1 5 1 27 2 7 1 26 3 9 5 27 8 7 1 28 9 5 1' },
        { tone: 'screen', d: '28 4 5 1 28 6 3 1' },
        { tone: 'blue', d: '24 9 3 2 23 10 3 2 22 11 3 2 21 12 3 2' },
        { tone: 'pale', d: '0 22 3 3 21 13 3 3' },
      ],
    },
  ],
};
