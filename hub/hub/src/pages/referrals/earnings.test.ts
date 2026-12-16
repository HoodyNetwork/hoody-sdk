import { describe, expect, it } from 'vitest';
import { MEMBER } from './fixtures';
import { selectMe } from './logic';

const earned = (monthly: unknown[]) => selectMe({ data: { ...MEMBER, monthly } }).earnedCents;

describe('Twelve-month earnings', () => {
  it('sums the Earned column to the cent, independently of available and reversed credit', () => {
    expect(earned(MEMBER.monthly)).toBe(2040);
    expect(earned([{ month: '2026-09', earned: '0.01', reversed: '0.01' }, { month: '2026-08', earned: '0.29' }])).toBe(30);
    expect(earned([])).toBe(0);
  });

  it('withholds a total for duplicate, malformed or incomplete history', () => {
    const row = MEMBER.monthly[0]!;
    expect(earned([row, row])).toBeNull();
    expect(earned([row, { month: 'bad', earned: '1.00' }])).toBeNull();
    expect(earned([{ month: '2026-10', earned: '1' }])).toBeNull();
    expect(earned([{ month: '2026-10' }])).toBeNull();
    expect(earned(Array.from({ length: 10 }, (_, i) => ({ month: `2026-${i === 0 ? '10' : '0' + i}`, earned: '9999999999999.99' })))).toBeNull();
  });
});
