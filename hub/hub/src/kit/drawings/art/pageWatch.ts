// Page Watch: a detective's hat and a magnifying glass with an eye in it.
import { ARM, WORKER, type Art } from '../shapes';

export const artPageWatch: Art = {
  size: [48, 48],
  bright: true,
  parts: [
    { at: [0, 9], of: WORKER },
    { at: [0, 9], of: ARM },
    { tone: 'lit', d: '14 25 4 7 22 25 4 7' },
    { tone: 'top', d: '15 4 15 1' },
    { tone: 'case', d: '14 5 18 5' },
    { tone: 'teal', d: '14 10 19 2' },
    { tone: 'screen', d: '8 12 30 2 10 14 26 2' },
    { tone: 'top', d: '34 35 4 3 32 37 4 3 30 39 4 3' },
    { tone: 'pale', d: '29 38 4 4' },
    { tone: 'top', d: 'M37 20H43V21H45V22H46V23H47V25H48V31H47V33H46V34H45V35H43V36H37V35H35V34H34V33H33V31H32V25H33V23H34V22H35V21H37Z' },
    { tone: 'screen', d: 'M38 22H42V23H44V24H45V26H46V30H45V32H44V33H42V34H38V33H36V32H35V30H34V26H35V24H36V23H38Z' },
    { tone: 'teal', d: '37 25 6 1 36 26 8 1 35 27 10 2 36 29 8 1 37 30 6 1' },
    { tone: 'screen', d: '38 26 4 4', once: 'look' },
    { tone: 'teal', d: '39 27 2 2', once: 'look' },
  ],
};
