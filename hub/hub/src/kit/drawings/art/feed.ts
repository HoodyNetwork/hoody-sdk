// The Feed: the Bot holds up a card with a question and its answers, and one of them is pressed.
import { BOT, type Art } from '../shapes';

export const artFeed: Art = {
  size: [71, 39],
  parts: [
    { at: [0, 0], of: BOT },
    { tone: 'light', d: '44 0 26 1', move: 'wave' },
    { tone: 'front', d: '44 1 26 28', move: 'wave' },
    { tone: 'side', d: '70 1 1 28 45 29 26 1', move: 'wave' },
    { tone: 'pale', d: '44 8 3 4', move: 'wave' },
    { tone: 'seam', d: '47 8 1 4 49 17 13 2 49 26 15 2', move: 'wave' },
    { tone: 'screen', d: '53 3 9 11 52 4 11 9 48 20 19 5', move: 'wave' },
    { tone: 'lit', d: '56 5 3 1 55 6 2 1 58 6 2 2 57 8 2 2 57 11 2 1 50 21 3 3', move: 'wave' },
    { tone: 'pale', d: '55 22 9 1', move: 'wave' },
  ],
};
