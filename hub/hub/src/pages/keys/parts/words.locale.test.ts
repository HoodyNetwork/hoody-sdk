// Key dates are written in the Hub's language (hubLocale), never a fixed English.
import { describe, expect, it, vi } from 'vitest';

vi.mock('@kit/pure', async (orig) => ({ ...(await orig<Record<string, unknown>>()), hubLocale: () => 'de-DE' }));

describe('key dates', () => {
  it('the UTC day and the local time follow the Hub language', async () => {
    const { dayUtc, localTime } = await import('./words.pure');
    const iso = '2027-01-18T09:30:00Z';
    expect(dayUtc(iso)).toBe(new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(iso)));
    expect(dayUtc(iso)).not.toBe(new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(iso)));
    expect(localTime(iso)).toBe(new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' }).format(Date.parse(iso)));
  });
});
