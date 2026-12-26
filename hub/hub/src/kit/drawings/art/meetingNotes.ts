// Meeting Notes: what is said goes into its headset, and comes out as the list of who does what.
import { ARM, WORKER, type Art } from '../shapes';

export const artMeetingNotes: Art = {
  size: [48, 48],
  bright: true,
  parts: [
    { at: [0, 9], of: WORKER },
    { at: [0, 9], of: ARM },
    { tone: 'lit', d: '15 25 4 7 23 25 4 7' },
    { tone: 'case', d: '14 11 17 2 12 12 3 3 10 14 3 3 9 16 2 8 12 15 2 1 11 17 1 1 30 12 3 3 32 14 4 8' },
    { tone: 'top', d: '14 11 17 1' },
    { tone: 'coral', d: '7 23 3 9 32 21 4 11 31 22 6 9' },
    { tone: 'screen', d: '33 24 2 5' },
    { tone: 'top', d: '31 31 1 4 28 34 3 1' },
    { tone: 'coral', d: '25 33 3 3' },
    { tone: 'coral', d: 'M39 6H47V7H48V14H47V15H42V17H40V15H39V14H38V7H39Z' },
    { tone: 'screen', d: '40 9 6 1 40 11 4 1' },
    { tone: 'case', d: '32 31 15 16' },
    { tone: 'paper', d: '33 33 13 13' },
    { tone: 'top', d: '36 30 7 3' },
    { tone: 'coral', d: '34 34 3 3', once: 'tick1' },
    { tone: 'coral', d: '34 38 3 3', once: 'tick2' },
    { tone: 'coral', d: '34 42 3 3', once: 'tick3' },
    { tone: 'line', d: '38 35 7 1 38 39 7 1 38 43 5 1' },
    { tone: 'pale', d: '30 37 4 4' },
  ],
};
