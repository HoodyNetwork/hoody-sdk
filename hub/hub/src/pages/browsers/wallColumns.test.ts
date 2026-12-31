// Vitest: how many browsers stand side by side on the wall.
import { describe, expect, it } from 'vitest';
import { wallColumns, type WallSize } from './wallColumns';

const holes = (room: number, count: number, size: WallSize) => { const n = wallColumns(room, count, size); return Math.ceil(count / n) * n - count; };

describe('wallColumns', () => {
  it('a full page keeps the columns its size names', () => {
    for (const room of [1400, 2400, 3200]) {
      expect(wallColumns(room, 4, '4')).toBe(2);
      expect(wallColumns(room, 9, '9')).toBe(3);
      expect(wallColumns(room, 16, '16')).toBe(4);
    }
  });

  it('four or eight browsers at nine a page leave no hole in the last row', () => {
    expect(holes(1400, 4, '9')).toBe(0);
    expect(holes(1400, 8, '9')).toBe(0);
    expect(wallColumns(1400, 4, '9')).toBe(2);
  });

  it('a phone has one tile in a row, two of the small ones', () => {
    for (const count of [1, 2, 5, 9]) {
      expect(wallColumns(358, count, '4')).toBe(1);
      expect(wallColumns(358, count, '9')).toBe(1);
    }
    expect(wallColumns(358, 16, '16')).toBe(2);
  });

  it('never leaves more holes than the columns of a full page would', () => {
    for (let room = 320; room <= 3200; room += 17) {
      for (const size of ['4', '9', '16'] as const) {
        const full = room < 560 ? (size === '16' ? 2 : 1) : room < 860 ? 2 : { 4: 2, 9: 3, 16: 4 }[size];
        for (let count = 1; count <= Number(size); count++) expect(holes(room, count, size), `${room} px, ${count} of ${size}`).toBeLessThanOrEqual(Math.ceil(count / full) * full - count);
      }
    }
  });
});
