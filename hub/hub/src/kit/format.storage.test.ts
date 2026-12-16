// formatStorage: one wording for disk and storage sizes given in GB, in steps of 1000 (memory: formatMemory, in
// format.storage-policy.test.ts).
import { describe, expect, it } from 'vitest';
import { formatStorage } from './format';

describe('kit: formatStorage', () => {
  it('under 1000 GB reads in GB, whole numbers without ".0"', () => {
    expect(formatStorage(0)).toBe('0 GB');
    expect(formatStorage(1)).toBe('1 GB');
    expect(formatStorage(256)).toBe('256 GB');
    expect(formatStorage(960)).toBe('960 GB');
    expect(formatStorage(999)).toBe('999 GB');
    expect(formatStorage(999.4)).toBe('999.4 GB');
    expect(formatStorage(0.5)).toBe('0.5 GB');
    expect(formatStorage(12.0)).toBe('12 GB');
  });

  it('from 1000 GB reads in TB, in decimal steps, with no ".0"', () => {
    expect(formatStorage(1000)).toBe('1 TB');
    expect(formatStorage(1500)).toBe('1.5 TB');
    expect(formatStorage(1920)).toBe('1.92 TB');
    expect(formatStorage(2000)).toBe('2 TB');
    expect(formatStorage(2880)).toBe('2.88 TB');
    expect(formatStorage(3840)).toBe('3.84 TB');
    expect(formatStorage(7680)).toBe('7.68 TB');
    expect(formatStorage(8000)).toBe('8 TB');
    // A size just over a whole TB rounds to two decimals and drops trailing zeros.
    expect(formatStorage(1001)).toBe('1 TB');
    expect(formatStorage(1024)).toBe('1.02 TB');
    expect(formatStorage(1010)).toBe('1.01 TB');
  });

  it('from 1000 TB reads in PB', () => {
    expect(formatStorage(1000 * 1000)).toBe('1 PB');
    // A size that rounds up to the next step reads in that step, never "1,000 TB".
    expect(formatStorage(1000 * 1000 - 1)).toBe('1 PB');
    expect(formatStorage(999.96)).toBe('1 TB');
    expect(formatStorage(1.5 * 1000 * 1000)).toBe('1.5 PB');
  });

  it('follows the locale it is given', () => {
    expect(formatStorage(1500, { locale: 'de' })).toBe('1,5 TB');
    expect(formatStorage(1920, { locale: 'de' })).toBe('1,92 TB');
    expect(formatStorage(999.5, { locale: 'de' })).toBe('1 TB');
    expect(formatStorage(3840, { locale: 'fr' })).toMatch(/^3,84\sTB$/);
  });

  it('a value that is not a finite size of zero or more shows a dash', () => {
    expect(formatStorage(-1)).toBe('—');
    expect(formatStorage(Number.NaN)).toBe('—');
    expect(formatStorage(Number.POSITIVE_INFINITY)).toBe('—');
  });
});
