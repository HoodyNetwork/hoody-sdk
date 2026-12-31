// A clock time before ten, in every language of the Hub: with one hour digit or two, as that language itself writes a short
// time ("9:05 AM" in English, "09:05" in German). Alone and beside a day it is the same.
import { afterEach, describe, expect, it } from 'vitest';
import { formatDateTime, formatShortDateTime, formatTime } from './format';
import { HUB_LANGUAGES, hourDigits, installLanguage } from './lang';

afterEach(() => installLanguage('en', null, []));
/** 9:05 in this machine's own time zone. */
const AT = new Date(2026, 0, 14, 9, 5);
/** How each language writes it (CLDR). */
const WRITTEN: Record<string, string> = {
  en: '9:05 AM', ar: '9:05 ص', de: '09:05', es: '9:05', fr: '09:05', id: '09.05', it: '09:05', ja: '9:05', ko: '오전 9:05', 'pt-BR': '09:05', tr: '09:05', 'zh-Hans': '09:05',
};
/** Without the spaces and direction marks an Intl version may choose differently. */
const plain = (s: string) => s.replace(/[\u200e\u200f\u061c]/g, '').replace(/\s/gu, ' ');

describe('a clock time before ten', () => {
  it.each(HUB_LANGUAGES.map((l) => [l.tag, l.intl] as const))('%s: as the language writes it, alone and beside a day', (tag, intl) => {
    installLanguage(tag, {}, [tag]);
    const time = plain(formatTime(AT));
    expect(time).toBe(WRITTEN[tag]);
    expect(plain(formatDateTime(AT))).toContain(time);
    expect(plain(formatShortDateTime(AT))).toContain(time);
    expect(hourDigits(intl)).toBe(/(^|\D)09/.test(time) ? '2-digit' : 'numeric');
  });
});
