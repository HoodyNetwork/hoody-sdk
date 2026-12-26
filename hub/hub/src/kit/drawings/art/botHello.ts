// Bots, none yet: the Bot says hello, and what you write stands beside it.
import { BOT, type Art } from '../shapes';

export const artBotHello: Art = {
  size: [88, 39],
  parts: [
    { tone: 'pale', d: '3 2 34 16 2 3 36 14 34 18 5 1 36 19 4 1 38 20 3 1' },
    { tone: 'screen', d: '7 6 24 2 7 10 16 2' },
    { at: [42, 0], of: BOT },
  ],
};
