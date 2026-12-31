// The heading of a day in the log and the time of a line: with the year when it is not today's.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dayLabel, shortClock } from './parts/words';

const OLD = new Date(2026, 11, 29, 9, 5).getTime();
afterEach(() => vi.useRealTimers());

describe('a day of the log', () => {
  it.each([[new Date(2026, 11, 31, 12), 'Tuesday, December 29', 'Dec 29, 9:05 AM'], [new Date(2027, 0, 2, 12), 'Tuesday, December 29, 2026', 'Dec 29, 2026, 9:05 AM']])('read on %s', (now, day, moment) => {
    vi.useFakeTimers({ toFake: ['Date'], now });
    expect(dayLabel(OLD)).toBe(day);
    expect(shortClock(OLD).replace(/\s/gu, ' ')).toBe(moment);
  });
});
