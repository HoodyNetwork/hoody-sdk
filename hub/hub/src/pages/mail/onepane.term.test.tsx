// In a terminal the mail page's rail gives way to an open email only where the list and the reader would not fit side
// by side beside it: the terminal's own line (BOTH_PANES_COLS columns of the list's width), not the web's 845 px.
import { expect, test } from 'bun:test';
import { BOTH_PANES_COLS } from '@kit/layouts/termBreaks';
import { ONE_PANE_MAX_PX } from './onePane';
import { railGivesWay } from './view';

const CELL = 8;
const RAIL = 25 * CELL;

test('the one-pane line is the terminal\'s both-panes width', () => {
  expect(ONE_PANE_MAX_PX).toBe(BOTH_PANES_COLS * CELL - 1);
});

test('room for both panes beside the rail: the rail stays', () => {
  for (const cols of [BOTH_PANES_COLS, 100, 105]) {
    expect(railGivesWay({ emailOpen: true, narrow: false, layoutW: RAIL + cols * CELL, railW: RAIL }), `${cols} columns`).toBe(false);
  }
});

test('too little room beside the rail, enough without it: the rail gives way', () => {
  expect(railGivesWay({ emailOpen: true, narrow: false, layoutW: RAIL + (BOTH_PANES_COLS - 6) * CELL, railW: RAIL })).toBe(true);
});
