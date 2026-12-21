// Notification times in the Hub's language, never the browser's (hub/AGENTS.md "Never ask the browser for the locale"):
// the weeks label (7-28 days) and the same-year day label were made with the browser's locale, so with the Hub in
// German they still read "3 weeks ago" / "Oct 23" beside German text.
import { afterEach, describe, expect, it } from 'vitest';
import { installLanguage } from '@kit/lang';
import { shortWhen } from './when';

const NOW = new Date('2026-12-18T12:00:00Z').getTime();
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();

afterEach(() => installLanguage('en', null, []));

describe('shortWhen follows the Hub language', () => {
  it('weeks and a same-year day in German, while the browser stays English', () => {
    installLanguage('de', {}, ['de']);
    expect(shortWhen(iso(NOW - 21 * DAY), NOW)).toBe(new Intl.RelativeTimeFormat('de', { numeric: 'auto' }).format(-3, 'week'));
    const oct = new Date('2026-10-23T12:00:00Z');
    expect(shortWhen(oct.toISOString(), NOW)).toBe(new Intl.DateTimeFormat('de', { month: 'short', day: 'numeric' }).format(oct));
  });

  it('English in the Hub stays English, whatever the browser says', () => {
    installLanguage('en', null, []);
    expect(shortWhen(iso(NOW - 21 * DAY), NOW)).toBe(new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(-3, 'week'));
    const oct = new Date('2026-10-23T12:00:00Z');
    expect(shortWhen(oct.toISOString(), NOW)).toBe(new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(oct));
  });

  it('changes with the language', () => {
    installLanguage('fr', {}, ['fr']);
    const fr = shortWhen(iso(NOW - 14 * DAY), NOW);
    installLanguage('en', null, []);
    expect(shortWhen(iso(NOW - 14 * DAY), NOW)).toBe('2 weeks ago');
    expect(fr).toBe(new Intl.RelativeTimeFormat('fr', { numeric: 'auto' }).format(-2, 'week'));
  });
});
