// The Hub's languages: which one a browser gets, what a translated table falls back to, and what a choice does.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addressWithLanguage, chooseLanguage } from './chooseLanguage';
import { formatAge, formatNumber } from './format';
import {
  FOLLOW_BROWSER_LANGUAGE, HUB_LANGUAGES, HUB_LANGUAGE_KEY, byLocale, hubDir, hubLanguage, hubLanguagesBuilt, hubLocale, installLanguage, languageName,
  layTables, localized, matchLanguage, resolveLanguage,
} from './lang';
import { makeT } from './strings';

const ALL = HUB_LANGUAGES.map((l) => l.tag);

afterEach(() => {
  installLanguage('en', null, []);
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('the list', () => {
  it('is English and eleven translations, each once, under its own name', () => {
    expect(ALL).toEqual(['en', 'ar', 'de', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'pt-BR', 'tr', 'zh-Hans']);
    expect(new Set(HUB_LANGUAGES.map((l) => l.name)).size).toBe(12);
    expect(languageName('ja')).toBe('日本語');
    expect(languageName('xx')).toBe('xx');
  });

  it('only Arabic is right to left, and it keeps Western digits', () => {
    expect(HUB_LANGUAGES.filter((l) => l.dir === 'rtl').map((l) => l.tag)).toEqual(['ar']);
    const ar = HUB_LANGUAGES.find((l) => l.tag === 'ar');
    expect(new Intl.NumberFormat(ar?.intl).format(1234.5)).toMatch(/^1[,.]?234[.,]5$/);
  });

  it('every tag and Intl locale is one Intl accepts', () => {
    for (const l of HUB_LANGUAGES) {
      expect(Intl.getCanonicalLocales(l.tag)).toEqual([l.tag]);
      expect(() => new Intl.PluralRules(l.intl)).not.toThrow();
    }
  });
});

describe('matchLanguage', () => {
  it.each([
    ['fr', 'fr'], ['fr-CA', 'fr'], ['FR_be', 'fr'], ['de-AT', 'de'], ['en-GB', 'en'], ['ja-JP', 'ja'], ['ar-EG', 'ar'], ['id-ID', 'id'],
    ['pt', 'pt-BR'], ['pt-BR', 'pt-BR'], ['pt-PT', 'pt-BR'],
    ['zh', 'zh-Hans'], ['zh-CN', 'zh-Hans'], ['zh-Hans-SG', 'zh-Hans'], ['zh-SG', 'zh-Hans'],
  ])('%s reads in %s', (tag, want) => {
    expect(matchLanguage(tag)).toBe(want);
  });

  it.each(['zh-TW', 'zh-Hant', 'zh-HK', 'zh-Hant-MO', 'ru', 'pl', 'br', 'nl-NL', '', 'x'])('%s has no Hub language', (tag) => {
    expect(matchLanguage(tag)).toBeNull();
  });
});

describe('resolveLanguage: the stored choice, then a link, then English; the browser is not asked', () => {
  it('a French browser with no link and no choice gets English', () => {
    expect(FOLLOW_BROWSER_LANGUAGE).toBe(false);
    expect(resolveLanguage({ browser: ['fr-FR', 'fr'] }, ALL)).toBe('en');
    expect(resolveLanguage({ stored: 'KO', link: 'ru', storedLink: 'xx', browser: ['de'] }, ALL)).toBe('en');
    // The menu's choice and a link decide as before.
    expect(resolveLanguage({ stored: 'ko', link: 'fr', storedLink: 'de', browser: ['it'] }, ALL)).toBe('ko');
    expect(resolveLanguage({ link: 'fr', storedLink: 'de', browser: ['it'] }, ALL)).toBe('fr');
    expect(resolveLanguage({ storedLink: 'de', browser: ['it'] }, ALL)).toBe('de');
  });
});

// The browser step, kept behind FOLLOW_BROWSER_LANGUAGE (off): these pass the switch on.
describe('resolveLanguage with the browser step on: the stored choice, then a link, then the browser, then English', () => {
  it('a stored choice wins over everything', () => {
    expect(resolveLanguage({ stored: 'ko', link: 'fr', browser: ['de-DE'] }, ALL, true)).toBe('ko');
  });

  it('a stored value that is not exactly a built language is ignored', () => {
    expect(resolveLanguage({ stored: 'KO', browser: ['de'] }, ALL, true)).toBe('de');
    expect(resolveLanguage({ stored: 'ru', browser: ['de'] }, ALL, true)).toBe('de');
    expect(resolveLanguage({ stored: 'fr', browser: ['de'] }, ['en', 'de'], true)).toBe('de');
    expect(resolveLanguage({ stored: '__proto__' }, ALL, true)).toBe('en');
  });

  it('the sign-in pages’ language comes next, by their own codes', () => {
    expect(resolveLanguage({ link: 'br', browser: ['de'] }, ALL, true)).toBe('pt-BR');
    expect(resolveLanguage({ link: 'zh', browser: ['de'] }, ALL, true)).toBe('zh-Hans');
    expect(resolveLanguage({ link: 'ja', browser: ['de'] }, ALL, true)).toBe('ja');
    expect(resolveLanguage({ link: 'en', browser: ['de'] }, ALL, true)).toBe('en');
  });

  it('a sign-in language the Hub does not have falls through to the browser', () => {
    for (const code of ['zht', 'ru', 'pl', 'th', 'no', 'da', 'bs', 'constructor', '']) expect(resolveLanguage({ link: code, browser: ['it'] }, ALL, true)).toBe('it');
  });

  it('the first browser language the Hub has, English included', () => {
    expect(resolveLanguage({ browser: ['nl', 'ru', 'tr-TR', 'fr'] }, ALL, true)).toBe('tr');
    expect(resolveLanguage({ browser: ['en-US', 'fr'] }, ALL, true)).toBe('en');
    expect(resolveLanguage({ browser: ['zh-TW', 'ja'] }, ALL, true)).toBe('ja');
  });

  it('nothing matches: English', () => {
    expect(resolveLanguage({}, ALL, true)).toBe('en');
    expect(resolveLanguage({ stored: null, link: null, browser: ['nl', 'sv'] }, ALL, true)).toBe('en');
    expect(resolveLanguage({ browser: ['fr'] }, ['en'], true)).toBe('en');
  });

  it('a link: the menu beats it, it beats an earlier link, and both beat the browser', () => {
    expect(resolveLanguage({ stored: 'ko', link: 'fr', storedLink: 'de', browser: ['it'] }, ALL, true)).toBe('ko');
    expect(resolveLanguage({ link: 'fr', storedLink: 'de', browser: ['it'] }, ALL, true)).toBe('fr');
    expect(resolveLanguage({ storedLink: 'de', browser: ['it'] }, ALL, true)).toBe('de');
    // A stored link value is used only as written by the page (an exact tag this build has).
    for (const kept of ['DE', 'br', 'xx', '']) expect(resolveLanguage({ storedLink: kept, browser: ['it'] }, ALL, true)).toBe('it');
    expect(resolveLanguage({ storedLink: 'de', browser: ['it'] }, ['en', 'it'], true)).toBe('it');
  });

  it('a link value is a Hub tag in any case, with _ for -, or the sign-in codes br and zh; nothing else', async () => {
    const { linkLanguage } = await import('./lang');
    for (const l of HUB_LANGUAGES) for (const v of [l.tag, l.tag.toUpperCase(), l.tag.toLowerCase(), l.tag.replace('-', '_')]) expect(linkLanguage(v), v).toBe(l.tag);
    expect([linkLanguage('br'), linkLanguage('BR'), linkLanguage('zh'), linkLanguage('PT_br'), linkLanguage('zh_hans')]).toEqual(['pt-BR', 'pt-BR', 'zh-Hans', 'pt-BR', 'zh-Hans']);
    for (const v of ['', ' fr', 'fr ', 'fr-FR', 'pt', 'zh-CN', 'zh-Hant', 'zht', 'ru', 'english', 'constructor', '__proto__', 'x'.repeat(40), '<b>', null, undefined]) expect(linkLanguage(v), String(v)).toBeNull();
  });
});

describe('the language in use', () => {
  const en = { hello: 'Hello', bye: 'Goodbye', 'files_one': '{{count}} file', 'files_other': '{{count}} files' };

  it('starts as English: the table is the English table itself', () => {
    expect(hubLanguage()).toBe('en');
    expect(hubLocale()).toBe('en');
    expect(hubDir()).toBe('ltr');
    expect(hubLanguagesBuilt()).toEqual(['en']);
    expect(localized('x/strings.en.json', en)).toBe(en);
  });

  it('a translated key reads translated; a key the translation lacks reads in English, alone', () => {
    installLanguage('fr', { 'x/strings.en.json': { hello: 'Bonjour' } }, ['fr', 'de']);
    const table = localized('x/strings.en.json', en);
    expect(table.hello).toBe('Bonjour');
    expect(table.bye).toBe('Goodbye');
    expect(en.hello).toBe('Hello');
    // A file the translation does not have at all stays English.
    expect(localized('y/strings.en.json', en)).toBe(en);
    expect(hubLanguage()).toBe('fr');
    expect(hubLanguagesBuilt()).toEqual(['en', 'de', 'fr']);
  });

  it('plural forms follow the language: Arabic picks among its six, Japanese has one', () => {
    installLanguage('ar', { 'x/strings.en.json': { files_zero: 'Z', files_one: 'O', files_two: 'T', files_few: 'F {{count}}', files_many: 'M {{count}}', files_other: 'X {{count}}' } }, ['ar']);
    const t = makeT(localized('x/strings.en.json', en) as Record<string, string>);
    expect([0, 1, 2, 3, 11, 100].map((count) => t('files', { count }))).toEqual(['Z', 'O', 'T', 'F 3', 'M 11', 'X 100']);
    expect(hubDir()).toBe('rtl');
    installLanguage('ja', { 'x/strings.en.json': { files_other: '{{count}} 件' } }, ['ja']);
    const j = makeT(localized('x/strings.en.json', en) as Record<string, string>);
    expect(j('files', { count: 1 })).toBe('1 件');
  });

  it('a plural form the translation lacks falls back to that base’s English', () => {
    installLanguage('fr', { 'x/strings.en.json': { hello: 'Bonjour' } }, ['fr']);
    const t = makeT(localized('x/strings.en.json', en) as Record<string, string>);
    expect(t('files', { count: 1 })).toBe('1 file');
    expect(t('files', { count: 5 })).toBe('5 files');
  });

  it('a plural family that reads in English takes its form by the English rules (French counts 0 as one)', () => {
    const runs = { ...en, runs_one: 'ran once', runs_other: 'ran {{count}} times' };
    installLanguage('fr', { 'x/strings.en.json': { hello: 'Bonjour', files_one: '{{count}} fichier', files_many: '{{count}} de fichiers', files_other: '{{count}} fichiers' } }, ['fr']);
    const table = localized('x/strings.en.json', runs) as Record<string, string>;
    const t = makeT(table);
    expect(t('runs', { count: 0 })).toBe('ran 0 times');
    expect(t('runs', { count: 1 })).toBe('ran once');
    // The translated family beside it still follows French: 0 and 1 are both "one".
    expect(t('files', { count: 0 })).toBe('0 fichier');
    expect(t('files', { count: 2 })).toBe('2 fichiers');
    // The mark is not a key: nothing that lists the table sees it.
    expect(Object.keys(table).sort()).toEqual([...Object.keys(runs), 'files_many'].sort());
    expect(JSON.stringify(table)).not.toContain('nglish');
  });

  it('a file the translation lacks reads in English by the English rules (French would call 0 "one")', () => {
    installLanguage('fr', { 'x/strings.en.json': { hello: 'Bonjour' } }, ['fr']);
    const t = makeT(localized('missing/strings.en.json', en) as Record<string, string>);
    expect([0, 1, 2].map((count) => t('files', { count }))).toEqual(['0 files', '1 file', '2 files']);
  });

  it('a family with no translated `_other` reads in English as a whole: a lone translated form is not mixed in', () => {
    installLanguage('fr', { 'x/strings.en.json': { hello: 'Bonjour', files_one: '{{count}} fichier', files_many: '{{count}} de fichiers' } }, ['fr']);
    const table = localized('x/strings.en.json', en) as Record<string, string>;
    const t = makeT(table);
    expect([0, 1, 2, 1_000_000].map((count) => t('files', { count }))).toEqual(['0 files', '1 file', '2 files', '1000000 files']);
    expect(table.files_many).toBeUndefined();
    expect(table.hello).toBe('Bonjour');
  });

  it('a family translated in part never mixes languages: the form it lacks gives way to its own `_other`', () => {
    installLanguage('fr', { 'x/strings.en.json': { files_other: '{{count}} fichiers' } }, ['fr']);
    const table = localized('x/strings.en.json', en) as Record<string, string>;
    expect(table.files_one).toBeUndefined();
    expect(makeT(table)('files', { count: 1 })).toBe('1 fichiers');
    expect(en.files_one).toBe('{{count}} file');
  });

  it('numbers and dates follow it through Intl', () => {
    expect(formatNumber(1234.5)).toBe('1,234.5');
    installLanguage('de', {}, ['de']);
    expect(hubLocale()).toBe('de');
    expect(formatNumber(1234.5)).toBe('1.234,5');
    installLanguage('ar', {}, ['ar']);
    expect(formatNumber(1234.5)).toBe('1,234.5');
  });

  it.each([['tr', '3 dk.', '3 gün'], ['ja', '3 分', '3 日'], ['de', '3 Min.', '3 Tg.']] as const)('a short age in %s has the units of that language', (code, minutes, days) => {
    installLanguage(code, {}, [code]);
    const now = Date.parse('2026-11-12T16:00:00Z');
    expect(formatAge(now - 3 * 60_000, now)).toBe(minutes);
    expect(formatAge(now - 3 * 86_400_000, now)).toBe(days);
  });

  it('byLocale makes its value once per language', () => {
    const make = vi.fn((l: string) => ({ l }));
    const get = byLocale(make);
    expect(make).not.toHaveBeenCalled();
    expect(get()).toBe(get());
    expect(make).toHaveBeenCalledTimes(1);
    installLanguage('it', {}, ['it']);
    expect(get().l).toBe('it');
    expect(make).toHaveBeenCalledTimes(2);
  });

  it('an unknown tag, or a translation without its tables, installs English', () => {
    installLanguage('xx', { a: {} }, ['xx']);
    expect(hubLanguage()).toBe('en');
    expect(hubLanguagesBuilt()).toEqual(['en']);
    installLanguage('fr', null, ['fr']);
    expect(hubLanguage()).toBe('en');
    expect(hubLanguagesBuilt()).toEqual(['en', 'fr']);
  });
});

describe('chooseLanguage', () => {
  const reload = () => {
    const fn = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, reload: fn } as Location);
    return fn;
  };

  it('keeps the choice on this device and reloads', () => {
    installLanguage('en', null, ['fr', 'ja']);
    const fn = reload();
    chooseLanguage('ja');
    expect(window.localStorage.getItem(HUB_LANGUAGE_KEY)).toBe('ja');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('English can be chosen back', () => {
    installLanguage('fr', {}, ['fr']);
    const fn = reload();
    chooseLanguage('en');
    expect(window.localStorage.getItem(HUB_LANGUAGE_KEY)).toBe('en');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('a language this build does not hold does nothing', () => {
    installLanguage('en', null, ['fr']);
    const fn = reload();
    chooseLanguage('de');
    chooseLanguage('xx');
    expect(window.localStorage.getItem(HUB_LANGUAGE_KEY)).toBeNull();
    expect(fn).not.toHaveBeenCalled();
  });

  it('the language shown is stored as the person’s own choice, with no reload', () => {
    // French is stored but its translation did not load: the page is in English. Choosing English ends the retries.
    window.localStorage.setItem(HUB_LANGUAGE_KEY, 'fr');
    installLanguage('fr', null, ['fr']);
    expect(hubLanguage()).toBe('en');
    const fn = reload();
    chooseLanguage('en');
    expect(window.localStorage.getItem(HUB_LANGUAGE_KEY)).toBe('en');
    expect(fn).not.toHaveBeenCalled();
    // The next visit: English is the stored choice, whatever the browser asks for.
    expect(resolveLanguage({ stored: window.localStorage.getItem(HUB_LANGUAGE_KEY), link: null, browser: ['fr-FR'] }, ['en', 'fr'])).toBe('en');
    // A language that came from the browser is pinned the same way.
    window.localStorage.clear();
    installLanguage('fr', {}, ['fr']);
    chooseLanguage('fr');
    expect(window.localStorage.getItem(HUB_LANGUAGE_KEY)).toBe('fr');
    expect(fn).not.toHaveBeenCalled();
  });

  it('the language shown, a part of which did not arrive: chosen again, it reloads', () => {
    installLanguage('fr', {}, ['fr']);
    const fn = reload();
    layTables('fr', { a: { b: 'c' } });
    chooseLanguage('fr');
    expect(fn).not.toHaveBeenCalled();
    layTables('fr', null);
    chooseLanguage('fr');
    expect(fn).toHaveBeenCalledTimes(1);
    // Another load starts whole again.
    installLanguage('fr', {}, ['fr']);
    chooseLanguage('fr');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('the address keeps every other part of its query as written', () => {
    expect(addressWithLanguage('file:///h/hoody-hub.html?hoody=localhost:5173', 'fr')).toBe('file:///h/hoody-hub.html?hoody=localhost:5173&lang=fr');
    expect(addressWithLanguage('file:///h/hoody-hub.html?lang=ar&hoody=127.0.0.1:8080&lang=de#/account?x=1', 'pt-BR')).toBe('file:///h/hoody-hub.html?lang=pt-BR&hoody=127.0.0.1:8080#/account?x=1');
    expect(addressWithLanguage('file:///h/hoody-hub.html', 'ja')).toBe('file:///h/hoody-hub.html?lang=ja');
    // A key that only looks like another one once decoded stays as it was written.
    expect(addressWithLanguage('file:///h/hoody-hub.html?%68oody=dev&lang=de', 'fr')).toBe('file:///h/hoody-hub.html?%68oody=dev&lang=fr');
    expect(addressWithLanguage('file:///h/hoody-hub.html?language=x&a=%20b#top', 'ja')).toBe('file:///h/hoody-hub.html?language=x&a=%20b&lang=ja#top');
    // Only the language field changes: empty fields, the order, an encoded value and a bare "#" stay; a key that
    // reads "lang" once decoded is the language (the page's first script reads it so), and is the one replaced.
    expect(addressWithLanguage('file:///h/hoody-hub.html?source=website&&state=demo%2f&%6cang=fr&code=demo%2B&#', 'de')).toBe('file:///h/hoody-hub.html?source=website&&state=demo%2f&lang=de&code=demo%2B&#');
    expect(addressWithLanguage('file:///h/hoody-hub.html?a=1&&b=2', 'de')).toBe('file:///h/hoody-hub.html?a=1&&b=2&lang=de');
    expect(addressWithLanguage('file:///h/hoody-hub.html?#x', 'de')).toBe('file:///h/hoody-hub.html?lang=de#x');
    expect(addressWithLanguage('file:///h/hoody-hub.html?l%61ng=fr&lang=ar&la+ng=x&%zzlang=y', 'de')).toBe('file:///h/hoody-hub.html?lang=de&la+ng=x&%zzlang=y');
  });

  it('a page opened as a file, the language shown chosen again: only the address changes, in place (no load, no sign-out)', () => {
    installLanguage('en', null, ['fr']);
    const replace = vi.fn();
    const fn = vi.fn();
    const href = 'file:///home/ada/hoody-hub.html?hoody=localhost:5173&lang=fr&x=#/account';
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, href, reload: fn, replace } as unknown as Location);
    const state = vi.spyOn(window.history, 'replaceState').mockImplementation(() => undefined);
    document.documentElement.setAttribute('data-hub-memory-only', '');
    try {
      // The French block did not load, English is shown, and English is chosen: the next load must not try French.
      chooseLanguage('en');
      expect(state.mock.calls.map((c) => c[2])).toEqual(['file:///home/ada/hoody-hub.html?hoody=localhost:5173&lang=en&x=#/account']);
      expect([replace.mock.calls.length, fn.mock.calls.length]).toEqual([0, 0]);
      expect(window.localStorage.getItem(HUB_LANGUAGE_KEY)).toBe('en');
    } finally {
      document.documentElement.removeAttribute('data-hub-memory-only');
    }
    // A served page writes nothing to its address for the same choice.
    state.mockClear();
    chooseLanguage('en');
    expect(state).not.toHaveBeenCalled();
  });

  it('a page opened as a file (storage in memory): the choice rides in the address, which a reload keeps', () => {
    installLanguage('en', null, ['fr', 'pt-BR']);
    const replace = vi.fn();
    const fn = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, href: 'file:///home/ada/hoody-hub.html?hoody=localhost:5173&lang=fr#/account', reload: fn, replace } as unknown as Location);
    document.documentElement.setAttribute('data-hub-memory-only', '');
    try {
      chooseLanguage('pt-BR');
    } finally {
      document.documentElement.removeAttribute('data-hub-memory-only');
    }
    expect(replace).toHaveBeenCalledWith('file:///home/ada/hoody-hub.html?hoody=localhost:5173&lang=pt-BR#/account');
    expect(fn).not.toHaveBeenCalled();
  });

  it('refused storage: nothing reloads (the same language would only be drawn again)', () => {
    installLanguage('en', null, ['fr']);
    const fn = reload();
    const refuse = () => {
      throw new Error('refused');
    };
    vi.spyOn(window, 'localStorage', 'get').mockReturnValue({ setItem: refuse, getItem: () => null } as unknown as Storage);
    chooseLanguage('fr');
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('language flags', () => {
  it('every language has a flag with artwork, and a short code', async () => {
    const { LANGUAGE_FLAGS, languageCode } = await import('./lang');
    const { LANGUAGE_FLAG_ART } = await import('./pickers/LanguageFlag');
    expect(Object.keys(LANGUAGE_FLAGS).sort()).toEqual(HUB_LANGUAGES.map((l) => l.tag).sort());
    for (const mark of Object.values(LANGUAGE_FLAGS)) expect(LANGUAGE_FLAG_ART, mark).toContain(mark);
    // The marks of hoody.com's language menu, under its names: English is the British flag, Arabic its script (no
    // country's flag), and no artwork is kept that no language uses.
    expect(LANGUAGE_FLAGS).toEqual({ en: 'gb', ar: 'ar-script', de: 'de', es: 'es', fr: 'fr', id: 'id', it: 'it', ja: 'jp', ko: 'kr', 'pt-BR': 'br', tr: 'tr', 'zh-Hans': 'cn' });
    expect([...LANGUAGE_FLAG_ART].sort()).toEqual(Object.values(LANGUAGE_FLAGS).sort());
    expect(HUB_LANGUAGES.map((l) => languageCode(l.tag))).toEqual(['EN', 'AR', 'DE', 'ES', 'FR', 'ID', 'IT', 'JA', 'KO', 'PT', 'TR', 'ZH']);
  });
});

