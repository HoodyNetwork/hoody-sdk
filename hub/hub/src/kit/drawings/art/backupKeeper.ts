// Backup Keeper: up at night for one job, in a nightcap, with a sheet and its copy.
import { ARM, WORKER, type Art } from '../shapes';

export const artBackupKeeper: Art = {
  size: [48, 48],
  bright: true,
  parts: [
    { at: [0, 9], of: WORKER },
    { at: [0, 9], of: ARM },
    { tone: 'lit', d: '14 29 5 3 23 29 5 3' },
    { tone: 'blue', d: '27 2 10 2 22 4 17 3 18 7 21 3 15 10 18 3' },
    { tone: 'pale', d: '36 9 5 5 35 10 7 3 12 13 22 4' },
    { tone: 'case', d: '32 21 11 14' },
    { tone: 'blue', d: '33 22 9 12' },
    { tone: 'case', d: '36 28 11 15', once: 'lift' },
    { tone: 'blue', d: '37 29 9 13', once: 'lift' },
    { tone: 'screen', d: '39 32 5 1 39 35 5 1 39 38 3 1', once: 'lift' },
    { tone: 'pale', d: '34 36 4 4', once: 'lift' },
  ],
};
