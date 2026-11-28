// kit/format storage formatters: one unit walk for bytes and GB (promote after
// rounding, through PB), "—" for a size that does not read, and "—" for a date that does not read.
import { describe, expect, it } from 'vitest';
import { bytesToGb, formatBytes, formatDate, formatDateTime, formatRelative, formatStorage } from './format';

const TB = 1024 ** 4;
const PB = 1024 ** 5;

describe('formatBytes and formatStorage agree at unit boundaries', () => {
  it('promotes a byte count that rounds to a whole step', () => {
    expect(formatBytes(1023.6)).toBe('1 KB');
    expect(formatBytes(1023)).toBe('1,023 B');
  });

  it('reads one byte under a TB as 1 TB from bytes and from GB', () => {
    expect(formatBytes(TB - 1)).toBe('1 TB');
    expect(formatStorage(bytesToGb(TB - 1))).toBe('1 TB');
    expect(formatBytes(TB)).toBe(formatStorage(bytesToGb(TB)));
  });

  it('goes on to PB in bytes, as the GB formatter does', () => {
    expect(formatBytes(PB)).toBe('1 PB');
    expect(formatBytes(PB - 1)).toBe('1 PB');
    expect(formatStorage(bytesToGb(PB))).toBe('1 PB');
    expect(formatBytes(1.5 * PB)).toBe('1.5 PB');
  });

  it('a fractional GB size between the two formatters\' roundings reads in one unit from both', () => {
    const GB = 1024 ** 3;
    for (const gb of [1023.5, 1023.75, 1023.9]) {
      expect(formatStorage(gb)).toBe('1 TB');
      expect(formatBytes(gb * GB)).toBe('1 TB');
    }
    expect(formatStorage(1023.4)).toBe('1,023.4 GB');
    expect(formatBytes(1023.4 * GB)).toBe('1,023 GB');
  });

  it('shows a dash for a size that does not read', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -1]) expect(formatBytes(bad)).toBe('—');
  });
});

describe('date formatters on a date that does not read', () => {
  it('shows a dash instead of throwing', () => {
    expect(formatDate('not a date')).toBe('—');
    expect(formatDateTime(Number.NaN)).toBe('—');
    expect(formatRelative('nope', Date.now())).toBe('—');
    expect(formatDate(Date.UTC(2026, 0, 2))).not.toBe('—');
  });
});
