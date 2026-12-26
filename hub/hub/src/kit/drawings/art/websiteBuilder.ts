// Website Builder: a hard hat, and the page it puts together block by block.
import { ARM, WORKER, type Art } from '../shapes';

export const artWebsiteBuilder: Art = {
  size: [48, 48],
  bright: true,
  parts: [
    { at: [0, 9], of: WORKER },
    { at: [0, 9], of: ARM },
    { tone: 'lit', d: '14 25 4 7 22 25 4 7' },
    { tone: 'blue', d: '17 7 14 2 14 9 20 2 13 11 22 4' },
    { tone: 'case', d: '22 6 4 8' },
    { tone: 'screen', d: '8 14 31 2' },
    { tone: 'case', d: '28 23 19 20' },
    { tone: 'top', d: '28 23 19 3' },
    { tone: 'pale', d: '30 24 1 1 32 24 1 1' },
    { tone: 'screen', d: '29 26 17 16' },
    { tone: 'blue', d: '30 27 6 7', once: 'tick1' },
    { tone: 'blue', d: '38 27 7 3', once: 'tick2' },
    { tone: 'blue', d: '38 31 7 3', once: 'tick3' },
    { tone: 'blue', d: '30 36 15 2 30 39 9 2', once: 'tick4' },
    { tone: 'pale', d: '26 36 4 4' },
  ],
};
