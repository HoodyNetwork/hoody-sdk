// Which folders stand beside the open one as columns, and how wide they are.
import { describe, expect, it } from 'vitest';
import { wayTo } from './Columns';
import { COLUMNS_ROOM, columnWidths, needOf } from './columnWidths';

describe('wayTo', () => {
  it('leads from the top of the computer down to the parent of the open folder', () => {
    expect(wayTo('/', '/home/ada/projects')).toEqual(['/', '/home', '/home/ada']);
    expect(wayTo('/', '/home')).toEqual(['/']);
  });
  it('is empty at the top itself', () => {
    expect(wayTo('/', '/')).toEqual([]);
    expect(wayTo('/srv/media', '/srv/media')).toEqual([]);
  });
  it('never shows a folder above the first folder of a place', () => {
    expect(wayTo('/srv/media', '/srv/media/2025/summer')).toEqual(['/srv/media', '/srv/media/2025']);
  });
});

describe('columnWidths', () => {
  it('draws no column where only the list has room', () => {
    expect(columnWidths(0, [200, 200])).toEqual([]);
    expect(columnWidths(579, [200, 200])).toEqual([]);
  });
  it('from the width on at which Columns is offered, one column fits, however long its names', () => {
    for (const need of [20, 200, 900]) {
      expect(columnWidths(COLUMNS_ROOM, [200, need])).toHaveLength(1);
      expect(columnWidths(COLUMNS_ROOM - 1, [200, need])).toEqual([]);
    }
  });
  it('draws the nearest folders first', () => {
    expect(columnWidths(420 + 200, [180, 200])).toEqual([200]);
    expect(columnWidths(420 + 200 + 180, [180, 200])).toEqual([180, 200]);
  });
  it('keeps every column between its smallest and its widest', () => {
    expect(columnWidths(2000, [20, 900])).toEqual([160, 248]);
  });
  it('a column takes less than its names need when only that is left', () => {
    expect(columnWidths(420 + 170, [240])).toEqual([170]);
  });
  it('never takes the room of the list', () => {
    for (const room of [580, 700, 900, 1300]) expect(columnWidths(room, [248, 248, 248, 248]).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(room - 420);
  });
});

describe('needOf', () => {
  it('grows with the longest name', () => {
    expect(needOf([])).toBe(100);
    expect(needOf(['a', 'documents'])).toBe(100 + 72);
  });
});
