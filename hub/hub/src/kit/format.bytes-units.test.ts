// kit/format storage formatters: one unit walk for bytes and GB (promote after
// rounding, through PB), "—" for a size that does not read, and "—" for a date that does not read.
import { describe, expect, it, vi } from 'vitest';
import * as format from './format';

const { bytesToGb, formatDate, formatDateTime, formatRelative, keepUnits } = format;
const TB = 1000 ** 4;
const PB = 1000 ** 5;
// The space before a unit has a test of its own below; every other test reads the words.
const plain = (shown: string): string => shown.replaceAll('\u00a0', ' ');
const formatBytes = (n: number): string => plain(format.formatBytes(n));
const formatStorage = (gb: number): string => plain(format.formatStorage(gb));

describe('a number and its unit on a page', () => {
  it('stand on one line: the space between them never breaks, in every size formatter', () => {
    expect(format.formatBytes(408_000_000)).toBe('408\u00a0MB');
    expect(format.formatBinaryBytes(24 * 1024)).toBe('24\u00a0KB');
    expect(format.formatStorage(1500)).toBe('1.5\u00a0TB');
    expect(format.formatMemory(6)).toBe('6\u00a0GB');
  });

  it('a count keeps its word, and only the space after a number changes', () => {
    expect(keepUnits('3 vCPU')).toBe('3\u00a0vCPU');
    expect(keepUnits('16 dedicated cores, 128 GB RAM')).toBe('16\u00a0dedicated cores, 128\u00a0GB RAM');
    expect(keepUnits('4 أنوية')).toBe('4\u00a0أنوية');
    expect(keepUnits('8 · 2')).toBe('8 · 2');
  });
});

it('many sizes share one number format per language and number of digits', () => {
  const made = vi.spyOn(Intl, 'NumberFormat');
  for (let i = 0; i < 50; i++) expect(plain(format.formatStorage(1500 + i * 1000, { locale: 'de' }))).toMatch(/^\d+,5 TB$/);
  expect(plain(format.formatStorage(1500, { locale: 'en' }))).toBe('1.5 TB');
  expect(made.mock.calls.length).toBeLessThanOrEqual(2);
  made.mockRestore();
});

describe('formatBytes and formatStorage agree at unit boundaries', () => {
  it('promotes a byte count that rounds to a whole step', () => {
    expect(formatBytes(999.6)).toBe('1 KB');
    expect(formatBytes(999)).toBe('999 B');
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
    const GB = 1000 ** 3;
    for (const gb of [999.5, 999.75, 999.9]) {
      expect(formatStorage(gb)).toBe('1 TB');
      expect(formatBytes(gb * GB)).toBe('1 TB');
    }
    expect(formatStorage(999.4)).toBe('999.4 GB');
    expect(formatBytes(999.4 * GB)).toBe('999 GB');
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
