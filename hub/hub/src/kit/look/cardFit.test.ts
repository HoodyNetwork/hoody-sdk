// Vitest: the one rule for cards side by side.
import { describe, expect, it } from 'vitest';
import { columnsFor } from './cardFit';

const sizes = { least: 285, most: 480 };
const widthOf = (room: number, n: number) => (room - 12 * (n - 1)) / n;

describe('columnsFor', () => {
  it('fourteen cards: two full rows on the widest screen, one below the other on a phone', () => {
    expect(columnsFor(3007, 14, sizes)).toBe(7);
    expect(columnsFor(358, 14, sizes)).toBe(1);
  });

  it('no card is ever narrower than the smallest, nor wider than the largest where one more would fit', () => {
    for (let room = 300; room <= 3400; room += 7) {
      for (const count of [1, 2, 5, 14, 30]) {
        const n = columnsFor(room, count, sizes);
        expect(widthOf(room, n)).toBeGreaterThanOrEqual(sizes.least);
        if (widthOf(room, n + 1) >= sizes.least) expect(widthOf(room, n)).toBeLessThanOrEqual(sizes.most);
      }
    }
  });

  it('takes the number of columns that leaves no hole, when there is one', () => {
    expect(columnsFor(1500, 8, sizes)).toBe(4);
    expect(columnsFor(1500, 10, sizes)).toBe(5);
  });
});
