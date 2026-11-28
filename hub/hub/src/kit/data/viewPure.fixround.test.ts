// Pure data-view rules: one empty-value rule for sorting (NaN and an invalid Date sort last in
// both directions), the shared table-preference decoder (a broken entry never blocks a write; the web's density
// survives a terminal write) and the shared range-end commit rule (web NumberField and terminal text agree).
import { describe, expect, it } from 'vitest';
import { compareValues, isEmptySortValue, sortRows, type SortValue } from './DataTableViewLogic';
import { decodeTablePrefs, mergeTablePrefs } from './tablePrefs';
import { rangeEnd } from './FilterChips.pure';

describe('sorting: empty and invalid values', () => {
  const bad = new Date('not a date');
  it('treats null, undefined, empty text, NaN and an invalid Date as empty', () => {
    for (const v of [null, undefined, '', Number.NaN, bad] as SortValue[]) expect(isEmptySortValue(v)).toBe(true);
    for (const v of [0, 'a', false, new Date(0)] as SortValue[]) expect(isEmptySortValue(v)).toBe(false);
  });

  it('numbers with NaN: valid values in order both ways, NaN last and in its original order', () => {
    const rows = [{ k: 'n1', v: Number.NaN }, { k: 'a', v: 2 }, { k: 'n2', v: Number.NaN }, { k: 'b', v: 1 }, { k: 'c', v: 3 }];
    expect(sortRows(rows, (r) => r.v, false).map((r) => r.k)).toEqual(['b', 'a', 'c', 'n1', 'n2']);
    expect(sortRows(rows, (r) => r.v, true).map((r) => r.k)).toEqual(['c', 'a', 'b', 'n1', 'n2']);
  });

  it('dates with an invalid Date: valid dates in order both ways, the invalid one last', () => {
    const rows = [{ k: 'x', v: bad }, { k: 'late', v: new Date('2026-02-01') }, { k: 'early', v: new Date('2026-01-01') }, { k: 'none', v: null }];
    expect(sortRows(rows, (r) => r.v as SortValue, false).map((r) => r.k)).toEqual(['early', 'late', 'x', 'none']);
    expect(sortRows(rows, (r) => r.v as SortValue, true).map((r) => r.k)).toEqual(['late', 'early', 'x', 'none']);
    expect(compareValues(bad, new Date(0))).toBe(1);
  });
});

describe('table preferences: one decoder', () => {
  it('reads malformed JSON or wrong types as not stored', () => {
    expect(decodeTablePrefs('{not json')).toEqual({});
    expect(decodeTablePrefs('[1,2]')).toEqual({});
    expect(decodeTablePrefs(null)).toEqual({});
    expect(decodeTablePrefs('{"hidden":"name","density":"huge","grouped":"yes","shown":["a",3]}')).toEqual({ shown: ['a'] });
  });

  it('a write over a broken entry replaces it (the column choice is kept)', () => {
    const next = mergeTablePrefs('{not json', { hidden: ['ram'] });
    expect(decodeTablePrefs(next)).toEqual({ hidden: ['ram'] });
  });

  it("a terminal write keeps the web's valid density and drops invalid fields", () => {
    const next = mergeTablePrefs('{"density":"compact","hidden":["a"],"grouped":"x"}', { hidden: ['b'], collapsed: [] });
    expect(JSON.parse(next)).toEqual({ density: 'compact', hidden: ['b'], collapsed: [] });
  });
});

describe('range filters: one commit rule', () => {
  const cores = { min: 2, max: 64 };
  it('an empty or non-numeric end stays open', () => {
    expect(rangeEnd('', cores)).toBeUndefined();
    expect(rangeEnd('  ', cores)).toBeUndefined();
    expect(rangeEnd('abc', cores)).toBeUndefined();
    expect(rangeEnd(Number.NaN, cores)).toBeUndefined();
    expect(rangeEnd(undefined, cores)).toBeUndefined();
  });

  it('a value outside the bounds is kept inside them, from text and from a number alike', () => {
    expect(rangeEnd('1', cores)).toBe(2);
    expect(rangeEnd(1, cores)).toBe(2);
    expect(rangeEnd('128', cores)).toBe(64);
    expect(rangeEnd('8', cores)).toBe(8);
  });

  it('an off-step value snaps to the step from the minimum', () => {
    expect(rangeEnd('5', { min: 2, max: 64, step: 2 })).toBe(6);
    expect(rangeEnd('4.9', { min: 0, step: 0.5 })).toBe(5);
    expect(rangeEnd('4.7', { min: 0, step: 0.5 })).toBe(4.5);
    expect(rangeEnd('65', { min: 2, max: 64, step: 4 })).toBe(62);
  });

  it('one bound alone: the other side stays open', () => {
    expect(rangeEnd('1', { min: 2 })).toBe(2);
    expect(rangeEnd('9', { min: 2 })).toBe(9);
    expect(rangeEnd('99', { max: 64 })).toBe(64);
    expect(rangeEnd('-5', { max: 64 })).toBe(-5);
  });

  it('a value past the maximum takes the last step at or below it', () => {
    expect(rangeEnd('1.2', { min: 0, max: 0.9999, step: 0.1 })).toBe(0.9);
    expect(rangeEnd('2', { min: 0, max: 1, step: 0.1 })).toBe(1);
    expect(rangeEnd('70', { max: 64, step: 5 })).toBe(60);
  });

  it('a minimum finer than the step keeps its own precision and the result stays inside both bounds', () => {
    expect(rangeEnd('1', { min: 0.004, max: 0.005, step: 0.1 })).toBe(0.004);
    expect(rangeEnd('0.2', { min: 0.005, max: 0.007, step: 0.1 })).toBe(0.005);
    expect(rangeEnd('0', { min: 0.004, max: 0.005, step: 0.1 })).toBe(0.004);
  });

  it('with no bounds a number passes as typed', () => {
    expect(rangeEnd('-3.25')).toBe(-3.25);
  });
});
