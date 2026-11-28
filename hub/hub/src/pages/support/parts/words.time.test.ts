// The Support send words name a clock time through the kit's one formatter (formatTime: the Hub language, "—" for a
// time that does not read).
import { describe, expect, it } from 'vitest';
import { formatTime, makeT } from '@kit/pure';
import strings from '../strings.en.json';
import type { SendResult } from '../data';
import { refusalWords } from './words';

const t = makeT(strings);

describe('refusalWords: the busy time', () => {
  it('is written by formatTime', () => {
    const now = Date.UTC(2026, 10, 24, 7, 0, 0);
    const r = { verdict: 'busy', retryAfterMs: 90 * 60_000 } as SendResult;
    expect(refusalWords(t, r, now)).toBe(t('error.busyAt', { time: formatTime(now + 90 * 60_000) }));
  });

  it('a time that does not read is "—", never "Invalid Date"', () => {
    const r = { verdict: 'busy', retryAfterMs: 1 } as SendResult;
    const words = refusalWords(t, r, 0, Number.NaN);
    expect(words).toBe(t('error.busyAt', { time: '—' }));
    expect(words).not.toContain('Invalid');
  });
});
