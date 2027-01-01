// Where a message box's list opens (boxListPlace.ts): the side with more room, clear of the top bar and the window's edge, and no
// jump while one types.
import { describe, expect, it } from 'vitest';
import { LIST_GAP, listBelow, listRoom } from './boxListPlace';

const seen = { top: 60, bottom: 900 };

describe('the room beside the box', () => {
  it('ends a gap before the top bar and before the lower edge, with a gap to the box', () => {
    expect(listRoom({ top: 300, bottom: 420 }, seen)).toEqual({ over: 300 - 60 - 2 * LIST_GAP, under: 900 - 420 - 2 * LIST_GAP });
  });
  it('is never less than nothing: a box scrolled away under the bar or out of the window', () => {
    expect(listRoom({ top: 20, bottom: 890 }, seen)).toEqual({ over: 0, under: 0 });
  });
});

describe('the side it opens to', () => {
  it('is the one with more room', () => {
    expect(listBelow({ over: 230, under: 460 })).toBe(true);
    expect(listBelow({ over: 640, under: 20 })).toBe(false);
  });
  it('stays while one types, also when the growing box leaves more room on the other side', () => {
    expect(listBelow({ over: 320, under: 300 }, true)).toBe(true);
    expect(listBelow({ over: 300, under: 320 }, false)).toBe(false);
  });
  it('turns only where its side has no room left and the other has more', () => {
    expect(listBelow({ over: 400, under: 40 }, true)).toBe(false);
    expect(listBelow({ over: 30, under: 40 }, true)).toBe(true);
  });
});
