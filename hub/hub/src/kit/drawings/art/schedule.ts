// Schedules: the clock says when, and your computer does the work by itself.
import { SCREEN_PROMPT, type Art } from '../shapes';

export const artSchedule: Art = {
  size: [76, 38],
  mirror: true,
  parts: [
    { tone: 'line', d: '34 16 1 5 35 17 1 3 27 18 2 1 31 18 2 1 36 18 1 1' },
    {
      at: [0, 7],
      keep: true,
      of: [
        { tone: 'case', d: '7 0 9 23 5 1 13 21 4 2 15 19 3 3 17 17 2 4 19 15 1 5 21 13 0 7 23 9' },
        { tone: 'screen', d: '8 2 7 19 6 3 11 17 5 4 13 15 4 5 15 13 3 6 17 11 2 8 19 7' },
        { tone: 'lit', d: '10 4 2 8 12 10 6 2' },
      ],
    },
    { computer: [39, 0], screen: SCREEN_PROMPT, keep: true },
  ],
};
