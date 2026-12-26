// Invoice Desk: a clerk's eyeshade, the stamp in one hand, in the other the bill, torn off below its total.
import { WORKER, type Art } from '../shapes';

export const artInvoiceDesk: Art = {
  size: [48, 48],
  bright: true,
  parts: [
    { at: [0, 9], of: WORKER },
    { tone: 'lit', d: '14 26 4 6 23 26 4 6' },
    { tone: 'case', d: '13 9 19 1 12 10 21 4' },
    { tone: 'top', d: '13 9 19 1' },
    { tone: 'screen', d: '14 10 17 1 10 14 25 1 8 15 29 3 9 18 27 1' },
    { tone: 'lit', d: '11 15 23 1 9 16 27 2' },
    { tone: 'case', d: '30 21 17 24 31 45 15 1 32 46 3 1 37 46 3 1 42 46 3 1' },
    { tone: 'paper', d: '31 22 15 22 32 44 3 1 37 44 3 1 42 44 3 1 33 45 1 1 38 45 1 1 43 45 1 1' },
    { tone: 'line', d: '33 25 6 1 41 25 3 1 33 28 6 1 41 28 3 1 33 31 6 1 41 31 3 1' },
    { tone: 'screen', d: '33 34 11 7' },
    { tone: 'lit', d: '35 36 7 3' },
    { tone: 'pale', d: '28 33 4 4' },
    { tone: 'case', d: '3 22 4 1 2 23 6 4 4 27 2 6 0 33 11 3', once: 'lift' },
    { tone: 'top', d: '3 22 4 1 0 33 11 1', once: 'lift' },
    { tone: 'screen', d: '0 36 11 3', once: 'lift' },
    { tone: 'lit', d: '1 37 9 1', once: 'lift' },
    { tone: 'pale', d: '1 28 8 4', once: 'lift' },
  ],
};
