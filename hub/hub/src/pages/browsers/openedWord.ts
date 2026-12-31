// The sign of a browser's state in the terminal, the same in the list (Wall.term.tsx) and on the opened browser (Stage.term.tsx).
import type { Doing, Item } from './logic';

export const openedWord = (doing: Doing): Item['tone'] => (
  { waits: 'wait', works: 'on', failed: 'bad', free: 'off', off: 'off' } as const)[doing];
