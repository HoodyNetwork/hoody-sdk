// Vitest: the Referrals dates (the next credit day, the monthly rows) take the Hub's language (hubLocale), never a
// fixed English locale, and keep the UTC calendar day and month west of UTC.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const hub = vi.hoisted(() => ({ locale: 'de' }));
vi.mock('@kit/pure', async (orig) => ({ ...(await orig<Record<string, unknown>>()), hubLocale: () => hub.locale }));
const { monthLabel, releaseDay } = await import('./logic');
// TZ as this file found it: set or absent.
const tzBefore = { set: Object.prototype.hasOwnProperty.call(process.env, 'TZ'), value: process.env.TZ };

describe('referral dates in the Hub language', () => {
  // vi.stubEnv restores TZ as it was, removing it when it was absent (an assignment would leave the string "undefined").
  beforeAll(() => {
    vi.stubEnv('TZ', 'America/New_York');
    // A day of another year than today's has its year.
    vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 10, 9) });
  });
  afterAll(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  it('German: the release day and the month read in German, on the UTC day', () => {
    hub.locale = 'de';
    expect(releaseDay('2026-12-03T00:00:00.000Z')).toBe(new Intl.DateTimeFormat('de', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 11, 3))));
    expect(releaseDay('2026-12-03T00:00:00.000Z')).toMatch(/^3\. Dez/);
    expect(monthLabel('2026-10')).toMatch(/^Okt/);
  });
  it('Japanese: another language, the same calendar day', () => {
    hub.locale = 'ja';
    expect(releaseDay('2026-12-03T00:00:00.000Z')).toBe('12月3日');
    expect(monthLabel('2026-10')).toBe('2026年10月');
  });
});

describe('after the dates', () => {
  it('TZ is as the file found it: absent stays absent, never the string "undefined"', () => {
    expect(Object.prototype.hasOwnProperty.call(process.env, 'TZ')).toBe(tzBefore.set);
    expect(process.env.TZ).toBe(tzBefore.value);
  });
});
