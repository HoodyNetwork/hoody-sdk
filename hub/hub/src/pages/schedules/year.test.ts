// A run in another year than today's is written with its year, on the clock it is written on; read on 29 December 2026 and
// on 2 January 2027.
import { describe, expect, it } from 'vitest';
import { clock, dayText } from './logic';
import { longDay } from './parts/newForm';

const DECEMBER = Date.UTC(2026, 11, 29, 12);
const JANUARY = Date.UTC(2027, 0, 2, 12);
const OLD = Date.UTC(2026, 11, 29, 9, 5);
const NEW = Date.UTC(2027, 1, 5, 9, 5);

describe('the year of a run', () => {
  it('stands only when it is not today\'s', () => {
    expect(clock(OLD, 'utc', 'en', true, DECEMBER)).toBe('Dec 29, 09:05');
    expect(clock(OLD, 'utc', 'en', true, JANUARY)).toBe('Dec 29, 2026, 09:05');
    expect(dayText(OLD, 'utc', 'en', DECEMBER)).toBe('Dec 29');
    expect(dayText(OLD, 'utc', 'en', JANUARY)).toBe('Dec 29, 2026');
    expect(longDay(NEW, 'UTC', DECEMBER)).toBe('Friday, February 5, 2027');
    expect(longDay(NEW, 'UTC', JANUARY)).toBe('Friday, February 5');
  });
  it('a fixed offset moves the moment and today alike', () => {
    const at = Date.UTC(2026, 11, 31, 23, 30);
    expect(dayText(at, 3600, 'en', Date.UTC(2027, 0, 1, 1))).toBe('Jan 1');
    expect(dayText(at, 0, 'en', Date.UTC(2027, 0, 1, 1))).toBe('Dec 31, 2026');
  });
  it('a time alone has no day and no year; an unknown zone and a time that does not read say nothing', () => {
    expect(clock(OLD, 'utc', 'en', false, JANUARY)).toBe('09:05');
    expect(clock(OLD, 'Nowhere/Land', 'en', true, JANUARY)).toBeNull();
    expect(dayText(Number.NaN, 'utc', 'en', JANUARY)).toBeNull();
  });
});
