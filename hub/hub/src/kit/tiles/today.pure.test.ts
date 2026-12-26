// Vitest: which rows of a plan are today's (today.pure.ts). Friday 25 December 2026 throughout.
import { describe, expect, it } from 'vitest';
import { dayOf, todayIn, todayRows } from './today.pure';

const FRIDAY = new Date(2026, 11, 25, 9, 30);
const rows = (column: readonly unknown[]) => [...todayIn(column, FRIDAY)];

describe('a column of weekdays', () => {
  it('marks today, long or short, with or without the dot, in any language of the Hub', () => {
    expect(rows(['Thursday', 'Friday', 'Saturday'])).toEqual([1]);
    expect(rows(['Thu', 'Fri', 'Sat'])).toEqual([1]);
    expect(rows(['Do.', 'Fr.', 'Sa.'])).toEqual([1]);
    expect(rows(['jeudi', 'VENDREDI', 'samedi'])).toEqual([1]);
    expect(rows(['木曜日', '金曜日'])).toEqual([1]);
    expect(rows(['الخميس', 'الجمعة'])).toEqual([1]);
  });
  it('marks every row of today where a day has several', () => {
    expect(rows(['Thursday', 'Friday', 'Friday', 'Saturday'])).toEqual([1, 2]);
  });
  it('marks none where today comes twice apart: nobody knows which week is meant', () => {
    expect(rows(['Friday', 'Saturday', 'Friday'])).toEqual([]);
  });
  it('marks none where a value is no weekday, where all are today, or where there is one row', () => {
    expect(rows(['Friday', 'Ada', 'Saturday'])).toEqual([]);
    expect(rows(['Friday', null])).toEqual([]);
    expect(rows(['Friday', 'Friday'])).toEqual([]);
    expect(rows(['Friday'])).toEqual([]);
    expect(rows(['Monday', 'Tuesday'])).toEqual([]);
  });
});

describe('a column of dates', () => {
  it('marks today’s, wherever it stands', () => {
    expect(rows(['2026-12-24', '2026-12-25', '2026-12-31'])).toEqual([1]);
    expect(rows(['2026-12-25', '2026-12-31', '2026-12-25'])).toEqual([0, 2]);
  });
  it('says nothing of a moment: a clock time tells it already', () => {
    expect(rows(['2026-12-25T08:00:00Z', '2026-12-24T08:00:00Z'])).toEqual([]);
  });
  it('a date is that day where the person is, and only a real one', () => {
    expect(dayOf('2026-12-25')).toBe(new Date(2026, 11, 25).getTime());
    for (const bad of ['2026-02-30', '2026-13-01', '25.12.2026', 20261225, null]) expect(dayOf(bad), String(bad)).toBeNull();
  });
});

it('the first column that tells it decides', () => {
  expect([...todayRows([['Ada', 'Thu'], ['Ben', 'Fri'], ['Eve', 'Sat']], FRIDAY)]).toEqual([1]);
  expect([...todayRows([], FRIDAY)]).toEqual([]);
});
