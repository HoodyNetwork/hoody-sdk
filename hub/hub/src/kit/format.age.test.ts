// The Hub counts the time to a moment in one way (format.ts): minutes under an hour, hours under a day, then days, always rounded down.
// A list says it short, a page says it long, and both name the same number.
import { describe, expect, it } from 'vitest';
import { formatAge, formatRelative } from './format';

const NOW = Date.parse('2026-11-12T16:00:00Z');
const S = 1000, M = 60 * S, H = 60 * M, D = 24 * H;

describe('the age of a moment', () => {
  it.each([
    [0, 'now', 'now'], [59 * S, 'now', '59 seconds ago'], [M, '1m', '1 minute ago'], [2 * M - 1, '1m', '1 minute ago'],
    [45 * M, '45m', '45 minutes ago'], [48 * M, '48m', '48 minutes ago'], [H - 1, '59m', '59 minutes ago'],
    [H, '1h', '1 hour ago'], [2 * H - 1, '1h', '1 hour ago'], [22 * H, '22h', '22 hours ago'], [D - 1, '23h', '23 hours ago'],
    [D, '1d', '1 day ago'], [2 * D - 1, '1d', '1 day ago'], [29 * D, '29d', '29 days ago'],
  ])('%i ms: %s in a list, %s on a page', (age, short, long) => {
    expect(formatAge(NOW - age, NOW)).toBe(short);
    expect(formatRelative(NOW - age, NOW)).toBe(long);
  });

  it('names the same number short and long at every age, and never one that has not been reached', () => {
    const sizes = { minute: M, hour: H, day: D, month: 30 * D, year: 365 * D };
    for (let age = M; age < 3 * 365 * D; age = Math.ceil(age * 1.013)) {
      const long = /^(\d+) (minute|hour|day|month|year)s? ago$/.exec(formatRelative(NOW - age, NOW));
      expect(long, `${age} ms`).not.toBeNull();
      expect(Number.parseInt(formatAge(NOW - age, NOW), 10), `${age} ms`).toBe(Number(long![1]));
      expect(Number(long![1]) * sizes[long![2] as keyof typeof sizes], `${age} ms`).toBeLessThanOrEqual(age);
    }
  });

  it('a moment ahead is rounded down too', () => {
    expect(formatRelative(NOW + 53 * M, NOW)).toBe('in 53 minutes');
    expect(formatRelative(NOW + 119 * M, NOW)).toBe('in 1 hour');
    expect(formatRelative(NOW + 47 * H, NOW)).toBe('in 1 day');
  });

  it('a month and a minute are not the same letter; what is no date is a dash', () => {
    expect(formatAge(NOW - 90 * D, NOW)).not.toBe(formatAge(NOW - 3 * M, NOW));
    expect(formatAge('nope', NOW)).toBe('—');
  });
});
