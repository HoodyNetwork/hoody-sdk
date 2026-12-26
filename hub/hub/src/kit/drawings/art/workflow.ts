// Workflows, none yet: a plan of joined steps on a sheet, and the computer that will run them.
import { SCREEN_PROMPT, type Art } from '../shapes';

export const artWorkflow: Art = {
  size: [77, 38],
  mirror: true,
  parts: [
    { tone: 'line', d: '35 16 1 5 36 17 1 3 28 18 2 1 32 18 2 1 37 18 1 1' },
    { tone: 'light', d: '0 2 24 1' },
    { tone: 'front', d: '0 3 24 33' },
    { tone: 'side', d: '24 3 1 34 1 36 23 1' },
    { tone: 'seam', d: '13 9 8 1 13 19 5 1 13 29 8 1' },
    { tone: 'case', d: '6 13 1 13' },
    { tone: 'screen', d: '4 6 5 7 3 7 7 5 4 16 5 7 3 17 7 5 4 26 5 7 3 27 7 5' },
    { tone: 'lit', d: '5 8 3 3' },
    { computer: [40, 0], screen: SCREEN_PROMPT, keep: true },
  ],
};
