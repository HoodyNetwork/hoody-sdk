import { describe, expect, it } from 'vitest';
import { acrossOf, isMixed, spotOf } from './places.pure';

const T = true, S = false; // tall (runs), short (off)

describe('the free place of a group', () => {
  it('stands under the short card beside a running one', () => {
    expect(acrossOf([S, T], 2, 4, true)).toBe(2);
    expect(spotOf([S, T], 2)).toMatchObject({ low: false, row: 2, column: 1, rows: 1, columns: 1, half: 2 });
  });
  it('makes no column of its own where it has room under a short card', () => expect(acrossOf([S, T], 4, 4, true)).toBe(2));
  it('stands beside a few cards of one height', () => {
    expect(acrossOf([T, T], 4, 4, true)).toBe(3);
    expect(spotOf([T, T], 3)).toMatchObject({ low: false, row: 1, column: 3, columns: 1 });
  });
  it('is a low line under cards that leave no hole', () => {
    expect(spotOf([T, T], 2)).toMatchObject({ low: true, row: 2, columns: 2 });
    expect(spotOf([T, S, S], 2)).toMatchObject({ low: true, row: 3 });
  });
  it('is as wide as what the last line leaves', () => expect(spotOf([S, S, S, S], 3)).toMatchObject({ low: false, row: 2, column: 2, columns: 2 }));
  it('takes the whole line of a server without a computer', () => {
    expect(acrossOf([], 3, 4, true)).toBe(1);
    expect(spotOf([], 1)).toMatchObject({ low: false, row: 1, column: 1 });
  });
  it('counts no card double where only one stands in a line', () => expect(isMixed([S, T], 1)).toBe(false));
});
