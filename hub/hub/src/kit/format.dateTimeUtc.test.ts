// formatDateTimeUtc: a moment both sides have to read alike (when computers stop), in UTC and with the zone said.
import { describe, expect, it } from 'vitest';
import { formatDateTimeUtc } from './format';

describe('kit: formatDateTimeUtc', () => {
  it('the date and the 24-hour time in UTC, with the zone', () => {
    expect(formatDateTimeUtc('2026-11-02T18:20:00Z')).toBe('Nov 2, 2026, 18:20 UTC');
    // Midnight is 00, and an offset is turned into UTC.
    expect(formatDateTimeUtc('2026-11-03T02:05:00+02:00')).toBe('Nov 3, 2026, 00:05 UTC');
  });
  it('a value that does not read is a dash', () => {
    expect(formatDateTimeUtc('soon')).toBe('—');
  });
});
