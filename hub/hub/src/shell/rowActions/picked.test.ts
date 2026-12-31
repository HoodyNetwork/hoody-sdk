// Choosing several rows: one press, a range with Shift in the order the rows stand in, and nothing chosen that left the list.
import { afterEach, describe, expect, it } from 'vitest';
import { picked } from './picked';

const rows = ['a', 'b', 'c', 'd', 'e'];
const all = () => [...picked.all()].sort();

describe('choosing several rows', () => {
  afterEach(() => picked.clear());

  it('a press chooses one row, a second one lets it go', () => {
    picked.press('b', rows, false);
    expect(all()).toEqual(['b']);
    picked.press('b', rows, false);
    expect(all()).toEqual([]);
  });

  it('Shift chooses every row between, in both directions', () => {
    picked.press('b', rows, false);
    picked.press('d', rows, true);
    expect(all()).toEqual(['b', 'c', 'd']);
    picked.clear();
    picked.press('e', rows, false);
    picked.press('c', rows, true);
    expect(all()).toEqual(['c', 'd', 'e']);
  });

  it('Shift without a first row, or with one that is folded away, chooses only the row pressed', () => {
    picked.press('c', rows, true);
    expect(all()).toEqual(['c']);
    picked.press('e', ['d', 'e'], true);
    expect(all()).toEqual(['c', 'e']);
  });

  it('a row that left the list is not chosen any more', () => {
    picked.press('a', rows, false);
    picked.press('b', rows, true);
    picked.keep(new Set(['b', 'c']));
    expect(all()).toEqual(['b']);
  });
});
