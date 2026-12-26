// Daily Desk: a page boy's cap, and one board with a line for every other Bot, each with that Bot's colour in front.
import { ARM, WORKER, type Art } from '../shapes';

export const artDailyDesk: Art = {
  size: [48, 48],
  bright: true,
  parts: [
    { at: [0, 9], of: WORKER },
    { at: [0, 9], of: ARM },
    { tone: 'lit', d: '14 25 4 6 23 25 4 6' },
    { tone: 'top', d: '15 8 17 1' },
    { tone: 'case', d: '22 6 3 2 15 9 17 4 14 13 19 3' },
    { tone: 'green', d: '16 10 15 2' },
    { tone: 'screen', d: '14 15 19 1' },
    { tone: 'case', d: '30 21 17 21' },
    { tone: 'screen', d: '31 22 15 19' },
    { tone: 'blue', d: '33 28 2 2' },
    { tone: 'teal', d: '33 32 2 2' },
    { tone: 'orange', d: '33 36 2 2' },
    { tone: 'green', d: '33 24 2 2' },
    { tone: 'green', d: '37 24 7 2', once: 'tick1' },
    { tone: 'green', d: '37 28 7 2', once: 'tick2' },
    { tone: 'green', d: '37 32 5 2', once: 'tick3' },
    { tone: 'green', d: '37 36 6 2', once: 'tick4' },
    { tone: 'pale', d: '28 36 4 4' },
  ],
};
