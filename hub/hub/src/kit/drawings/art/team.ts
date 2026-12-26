// Agents: several Bots, one colour for each.
import { SMALL_BOT, type Art } from '../shapes';

export const artTeam: Art = {
  size: [75, 27],
  parts: [
    { tone: 'line', d: '0 26 3 1 6 26 3 1 12 26 3 1 18 26 3 1 24 26 3 1 30 26 3 1 36 26 3 1 42 26 3 1 48 26 3 1 54 26 3 1 60 26 3 1 66 26 3 1 72 26 3 1' },
    { tone: 'pale', d: '71 18 4 3 0 19 4 3' },
    { tone: 'case', d: '71 14 3 2 1 15 2 4 3 15 1 2 72 16 2 2' },
    { at: [28, 0], of: SMALL_BOT, own: 'lit' },
    { at: [4, 6], of: SMALL_BOT, own: 'orange' },
    { at: [52, 6], of: SMALL_BOT, own: 'teal' },
  ],
};
