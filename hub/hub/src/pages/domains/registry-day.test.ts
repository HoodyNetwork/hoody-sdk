// Vitest: a registry calendar day (an expiry at 00:00 UTC) reads as that day everywhere, also west of UTC.
// The time zone is set before any date is formatted in this file's worker.
process.env.TZ = 'America/New_York';

import { describe, expect, it } from 'vitest';
import { formatDay } from './parts/common';

describe('registry days', () => {
  it('an expiry at 00:00 UTC reads as its own day west of UTC, never the day before', () => {
    expect(new Date('2027-12-12T00:00:00.000Z').getDate()).toBe(11);
    expect(formatDay('2027-12-12T00:00:00.000Z')).toContain('12');
    expect(formatDay('2027-12-12T00:00:00.000Z')).not.toContain('11');
    expect(formatDay('2027-12-12T12:00:00.000Z')).toBe(formatDay('2027-12-12T00:00:00.000Z'));
  });
});
