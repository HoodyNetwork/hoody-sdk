// Server Caretaker: a cap with a lamp, a toolbox and a spanner. It repairs only after a yes.
import { WORKER, type Art } from '../shapes';

export const artServerCaretaker: Art = {
  size: [48, 48],
  bright: true,
  parts: [
    { at: [0, 9], of: WORKER },
    { tone: 'lit', d: '15 26 4 6 24 26 4 6' },
    { tone: 'orange', d: '19 8 9 1 16 9 16 2 14 11 20 4' },
    { tone: 'case', d: '7 14 26 2 11 16 20 1' },
    { tone: 'screen', d: '20 10 7 3' },
    { tone: 'lit', d: '22 11 3 1' },
    { tone: 'case', d: '6 29 3 2 5 30 2 4 3 35 1 3 9 35 1 3 0 38 13 8' },
    { tone: 'pale', d: '4 33 5 3' },
    { tone: 'top', d: '0 38 13 1' },
    { tone: 'orange', d: '1 41 11 2' },
    { tone: 'screen', d: '5 40 3 4' },
    { tone: 'case', d: '36 29 6 3' },
    { tone: 'top', d: '39 18 4 20 37 10 3 6 42 10 3 6 37 15 8 4', once: 'lift' },
    { tone: 'pale', d: '38 28 6 5', once: 'lift' },
  ],
};
