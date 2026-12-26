// What Hoody is: your own computers, the Bot on each of them, and you, with the same Bot on your phone.
import type { Art, Part } from '../shapes';

const ON_IT: readonly Part[] = [{ tone: 'lit', d: 'M5 1H8V7H17V10H20V14H17V17H8V14H17V10H8V14H5Z' }];

export const artHoody: Art = {
  size: [151, 44],
  parts: [
    { tone: 'pale', d: '10 14 8 1 9 15 10 1 8 16 12 8 9 24 10 1 10 25 8 3' },
    { tone: 'teal', d: '7 28 14 1 4 29 20 1 2 30 24 2 1 32 26 3 0 35 28 9' },
    { tone: 'case', d: '23 18 13 26 22 19 15 24' },
    { tone: 'screen', d: '23 21 13 20' },
    { tone: 'top', d: '27 19 5 1 28 42 3 1' },
    { tone: 'lit', d: '25 24 2 6 27 26 4 2 31 28 2 2 27 30 4 2' },
    { tone: 'seam', d: '25 35 9 1 25 37 6 1' },
    { tone: 'pale', d: '35 34 3 1 34 35 5 3 35 38 3 1' },
    { computer: [46, 0], screen: ON_IT },
    { computer: [114, 0], screen: ON_IT },
    { computer: [80, 6], screen: ON_IT },
  ],
};
