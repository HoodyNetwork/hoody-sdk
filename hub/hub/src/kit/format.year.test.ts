// A short date leaves the year out only when it is today's: read on 29 December 2026 and on 2 January 2027, in every
// language of the Hub, as that language writes it (CLDR).
import { afterEach, describe, expect, it } from 'vitest';
import { formatDay, formatShortDate, formatShortDateTime } from './format';
import { HUB_LANGUAGES, installLanguage } from './lang';

afterEach(() => installLanguage('en', null, []));
const DECEMBER = new Date(2026, 11, 29, 12).getTime();
const JANUARY = new Date(2027, 0, 2, 12).getTime();
const DAY = new Date(2026, 11, 29, 9, 5);
const NEXT = new Date(2027, 1, 5, 9, 5);
/** The 29 December 2026 in December, and in January. */
const WRITTEN: Record<string, [string, string]> = {
  en: ['Dec 29', 'Dec 29, 2026'], ar: ['29 ديسمبر', '29 ديسمبر 2026'], de: ['29. Dez.', '29. Dez. 2026'], es: ['29 dic', '29 dic 2026'],
  fr: ['29 déc.', '29 déc. 2026'], id: ['29 Des', '29 Des 2026'], it: ['29 dic', '29 dic 2026'], ja: ['12月29日', '2026年12月29日'],
  ko: ['12월 29일', '2026년 12월 29일'], 'pt-BR': ['29 de dez.', '29 de dez. de 2026'], tr: ['29 Ara', '29 Ara 2026'], 'zh-Hans': ['12月29日', '2026年12月29日'],
};
const plain = (s: string) => s.replace(/[\u200e\u200f\u061c]/g, '').replace(/\s/gu, ' ');

describe('a short date and its year', () => {
  it.each(HUB_LANGUAGES.map((l) => l.tag))('%s', (tag) => {
    installLanguage(tag, {}, [tag]);
    const [short, long] = WRITTEN[tag]!;
    expect(plain(formatShortDate(DAY, { now: DECEMBER }))).toBe(short);
    expect(plain(formatShortDate(DAY, { now: JANUARY }))).toBe(long);
    expect(plain(formatShortDateTime(DAY, DECEMBER))).not.toMatch(/2026/);
    expect(plain(formatShortDateTime(DAY, JANUARY))).toMatch(/2026/);
    // A day still to come, seen from the year before and from its own.
    expect(plain(formatShortDate(NEXT, { now: DECEMBER }))).toMatch(/2027/);
    expect(plain(formatShortDate(NEXT, { now: JANUARY }))).not.toMatch(/2027/);
  });
  it('reads both years in the zone the date is written in', () => {
    const at = Date.UTC(2026, 11, 31, 23, 30);
    const now = Date.UTC(2027, 0, 1, 1);
    expect(formatShortDate(at, { utc: true, now })).toBe('Dec 31, 2026');
    expect(formatDay(at, { month: 'short', day: 'numeric', timeZone: 'Asia/Tokyo' }, { now })).toBe('Jan 1');
    expect(formatDay(at, { month: 'short', day: 'numeric', timeZone: 'America/New_York' }, { now })).toBe('Dec 31');
  });
  it('a date that does not read is "—"; a zone that is unknown throws, as Intl does', () => {
    expect(formatShortDate('soon')).toBe('—');
    expect(formatShortDateTime(Number.NaN)).toBe('—');
    expect(() => formatDay(DAY, { day: 'numeric', timeZone: 'Nowhere/Land' })).toThrow(RangeError);
  });
});
