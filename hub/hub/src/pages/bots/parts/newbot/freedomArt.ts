import type { DrawingProps } from '@kit';

type Art = DrawingProps['art'];
/** A shape several drawings share, as Placed takes it. */
type Shared = Extract<Art['parts'][number], { of: unknown }>['of'];

const CHOICE_BOT: Shared = [
  { tone: 'case', d: '0 1 17 14 1 0 15 16' },
  { tone: 'top', d: '1 1 15 14' },
  { tone: 'side', d: '2 1 12 1 1 2 1 8' },
  { tone: 'screen', d: '1 2 13 13 2 1 11 1 15 4 1 5 15 12 1 2' },
  { tone: 'lit', d: '3 3 2 8 5 6 6 2 11 8 2 3 5 11 6 2' },
];

const CHOICE_HAND: Shared = [
  { tone: 'case', d: '1 0 4 6 0 1 6 4' },
  { tone: 'pale', d: '1 1 4 4' },
  { tone: 'paper', d: '1 1 3 3 4 1 1 2' },
  { tone: 'side', d: '2 4 1 1' },
];

export const artFreeTools: Art = {
  size: [48, 32],
  bright: true,
  parts: [
    { tone: 'line', d: '3 29 40 1 8 30 30 1' },
    { tone: 'case', d: '12 21 2 6 20 21 2 6 10 26 5 3 19 26 5 3' },
    { tone: 'top', d: '10 26 4 1 19 26 4 1' },
    { at: [9, 7], of: CHOICE_BOT },
    { tone: 'case', d: '6 16 4 2 5 17 2 5 25 16 10 2 32 17 2 3' },
    { at: [3, 20], of: CHOICE_HAND },
    { tone: 'screen', d: '26 20 17 10 31 17 7 4' },
    { tone: 'side', d: '32 18 5 1' },
    { tone: 'coral', d: '27 21 15 8' },
    { tone: 'orange', d: '27 21 14 1 27 22 1 1' },
    { tone: 'case', d: '27 24 15 1 33 23 3 4' },
    { tone: 'yellow', d: '34 24 1 2' },
    { at: [30, 14], of: CHOICE_HAND },
  ],
};

export const artFreeBuild: Art = {
  size: [48, 32],
  bright: true,
  parts: [
    { tone: 'line', d: '3 29 40 1 8 30 30 1' },
    { at: [10, 3], of: CHOICE_BOT },
    { tone: 'case', d: '5 13 5 2 6 14 2 5 26 13 4 4' },
    { tone: 'screen', d: '3 20 42 5 5 25 4 5 39 25 4 5' },
    { tone: 'orange', d: '4 21 40 3 6 25 2 4 40 25 2 4' },
    { tone: 'yellow', d: '4 21 40 1' },
    { tone: 'case', d: '5 10 2 8 4 10 5 3 4 8 1 3 8 8 1 3' },
    { tone: 'side', d: '5 11 3 1 6 12 1 5' },
    { at: [4, 13], of: CHOICE_HAND },
    { at: [17, 16], of: CHOICE_HAND },
    { tone: 'screen', d: '22 19 23 2 26 8 17 11' },
    { tone: 'blue', d: '27 9 15 10 41 7 5 1 43 5 1 5' },
    { tone: 'pale', d: '27 9 14 1 23 19 4 1' },
    { tone: 'yellow', d: '33 2 5 1 35 0 1 5' },
    { tone: 'paper', d: '33 13 3 2 34 12 1 4 35 2 1 1' },
  ],
};

const flame: Shared = [
  { tone: 'coral', d: '0 0 5 7 1 7 3 2 2 9 1 2' },
  { tone: 'yellow', d: '1 0 3 6 2 6 1 2' },
  { tone: 'paper', d: '2 0 1 4' },
];

export const artFreeAll: Art = {
  size: [48, 32],
  bright: true,
  parts: [
    { at: [12, 18], of: flame },
    { at: [29, 18], of: flame },
    { tone: 'case', d: '11 11 23 9 17 19 3 4 25 19 3 4 16 22 4 2 25 22 4 2' },
    { tone: 'blue', d: '12 12 21 6' },
    { at: [14, 3], of: CHOICE_BOT },
    { tone: 'case', d: '8 13 6 2 6 14 4 3 31 10 6 2 35 6 2 4' },
    { at: [3, 15], of: CHOICE_HAND },
    { at: [33, 2], of: CHOICE_HAND },
    { tone: 'yellow', d: '5 6 5 1 7 4 1 5 31 29 5 1 33 27 1 5' },
    { tone: 'blue', d: '39 17 5 1 41 15 1 5 7 24 1 3 21 26 1 4 26 27 1 2 41 8 1 3' },
    { tone: 'paper', d: '7 6 1 1 33 29 1 1' },
  ],
};
