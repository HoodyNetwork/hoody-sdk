// Which arrangement a page of this size gets. The sizes are those of the page's own element, without the Hub's bars.
import { describe, expect, it } from 'vitest';
import { roomOf } from './room';

const room = (w: number, h: number): string => {
  const r = roomOf({ w, h });
  return Object.entries(r).filter(([k, on]) => on && k !== 'real').map(([k]) => k).join(' ');
};

describe('the arrangement', () => {
  it('stands question and work side by side where there is room for both', () => {
    expect(room(1680, 1004)).toBe('wide');
    expect(room(1200, 824)).toBe('wide');
    expect(room(1040, 600)).toBe('wide low');
    expect(room(784, 692)).toBe('wide compact low');
  });
  it('is one column on an upright phone', () => {
    expect(room(390, 740)).toBe('compact');
    expect(room(360, 536)).toBe('compact low');
    expect(room(320, 464)).toBe('compact low tiny');
  });
  it('stands the answers beside the question where there is width and hardly any height', () => {
    // A phone on its side, and 200 % on 1440 x 900 and on 1920 x 1080.
    expect(room(844, 286)).toBe('compact low flat');
    expect(room(720, 346)).toBe('compact low flat');
    expect(room(960, 464)).toBe('compact low flat');
    // As high as one column needs: the answers stay below the question.
    expect(room(600, 420)).toBe('compact low tiny');
  });
  it('says nothing of a size where nothing is laid out', () => {
    expect(room(0, 0)).toBe('compact');
    expect(roomOf({ w: 0, h: 0 }).real).toBe(false);
  });
});
