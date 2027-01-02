// The Hub's languages and the one in use.
//
// The Hub is written in English (the strings.en.json files) and translated into the languages of HUB_LANGUAGES
// (strings.<tag>.json beside each English file). One language is in use for the life of a page: it is decided once,
// before any strings file is read (app/lang-boot.ts), so every text, plural rule and Intl formatter of the page agrees.
// Choosing another language stores the choice and reloads the page.
//
// This module only defines things: the list, the matching rules, and the holder that app/lang-boot.ts fills.
import type { StringTable } from './strings';

export interface HubLanguage {
  /** BCP 47 tag: the `<html lang>` value and the `<tag>` of strings.<tag>.json. */
  tag: string;
  /** The language's own name, shown as written in every language. */
  name: string;
  dir: 'ltr' | 'rtl';
  /** The locale given to Intl (numbers, dates, plurals). Arabic keeps Western digits, as its strings are written. */
  intl: string;
}

/** English, then the translations in tag order. */
const ENGLISH: HubLanguage = { tag: 'en', name: 'English', dir: 'ltr', intl: 'en' };

export const HUB_LANGUAGES: readonly HubLanguage[] = [
  ENGLISH,
  { tag: 'ar', name: 'العربية', dir: 'rtl', intl: 'ar-u-nu-latn' },
  { tag: 'de', name: 'Deutsch', dir: 'ltr', intl: 'de' },
  { tag: 'es', name: 'Español', dir: 'ltr', intl: 'es' },
  { tag: 'fr', name: 'Français', dir: 'ltr', intl: 'fr' },
  { tag: 'id', name: 'Bahasa Indonesia', dir: 'ltr', intl: 'id' },
  { tag: 'it', name: 'Italiano', dir: 'ltr', intl: 'it' },
  { tag: 'ja', name: '日本語', dir: 'ltr', intl: 'ja' },
  { tag: 'ko', name: '한국어', dir: 'ltr', intl: 'ko' },
  { tag: 'pt-BR', name: 'Português (Brasil)', dir: 'ltr', intl: 'pt-BR' },
  { tag: 'tr', name: 'Türkçe', dir: 'ltr', intl: 'tr' },
  { tag: 'zh-Hans', name: '简体中文', dir: 'ltr', intl: 'zh-Hans' },
];

/**
 * The mark that stands for each language on the language button and in its menu: a key of the artwork in
 * pickers/LanguageFlag.tsx. The same marks, under the same names, as hoody.com's language menu: a flag, and for
 * Arabic a mark of its script (a language of many places).
 */
export const LANGUAGE_FLAGS: Readonly<Record<string, string>> = {
  en: 'gb',
  ar: 'ar-script',
  de: 'de',
  es: 'es',
  fr: 'fr',
  id: 'id',
  it: 'it',
  ja: 'jp',
  ko: 'kr',
  'pt-BR': 'br',
  tr: 'tr',
  'zh-Hans': 'cn',
};

/** The short code a language shows beside its flag: "FR", "PT", "ZH". */
export const languageCode = (tag: string): string => (tag.split('-')[0] ?? tag).toUpperCase();

/** The language the Hub is written in, and the one every missing translation falls back to. */
export const HUB_SOURCE_LANGUAGE = 'en';

/** Where a choice made in the language menu is kept (localStorage). A device preference, like the theme: sign-out
 *  keeps it. */
export const HUB_LANGUAGE_KEY = 'hub.v3.lang';

/** A language's own name; the tag itself for one the list does not hold. */
export const languageName = (tag: string): string => HUB_LANGUAGES.find((l) => l.tag === tag)?.name ?? tag;

/**
 * The Hub language a browser language tag reads in, or null. Any Portuguese reads the Brazilian translation. Chinese
 * reads Simplified unless the tag asks for Traditional (Hant, or the regions that write it), which the Hub does not have.
 */
export function matchLanguage(tag: string): string | null {
  const [primary = '', ...rest] = tag.trim().toLowerCase().split(/[-_]/);
  if (primary === 'zh') return rest.some((s) => s === 'hant' || s === 'tw' || s === 'hk' || s === 'mo') ? null : 'zh-Hans';
  if (primary === 'pt') return 'pt-BR';
  return HUB_LANGUAGES.find((l) => l.tag === primary)?.tag ?? null;
}

/** Where the language a link asked for is kept (localStorage; written by public/auth/fouc.js, read here). */
export const HUB_LANGUAGE_LINK_KEY = 'hub.v3.lang_link';

/** The sign-in pages' own codes that are not the Hub's tags. */
const SIGN_IN_CODES: Readonly<Record<string, string>> = { br: 'pt-BR', zh: 'zh-Hans' };

/**
 * The Hub language a link's `?lang=` value names, or null: one of the Hub's tags (any case, `_` for `-`) or a sign-in
 * code (`br`, `zh`). Nothing else: no region guessing ("fr-CA" is not a link value). public/auth/fouc.js holds the
 * same rule for the pages it starts (app/lang-link.test.ts compares the two).
 */
export function linkLanguage(value: string | null | undefined): string | null {
  if (typeof value !== 'string' || value.length > 16) return null;
  const key = value.toLowerCase().replace(/_/g, '-');
  if (Object.hasOwn(SIGN_IN_CODES, key)) return SIGN_IN_CODES[key] ?? null;
  return HUB_LANGUAGES.find((l) => l.tag.toLowerCase() === key)?.tag ?? null;
}

/**
 * Whether a visitor with no menu choice and no link gets the browser's language. Off: such a visitor gets English.
 * public/auth/fouc.js holds the same switch (`followBrowser`); the two change together (app/lang-link.test.ts).
 */
export const FOLLOW_BROWSER_LANGUAGE = false;

export interface LanguageSources {
  /** The choice made in the language menu (HUB_LANGUAGE_KEY), as read. */
  stored?: string | null | undefined;
  /** The address's `?lang=` value, while the address still carries it (a page opened as a file; storage refused). */
  link?: string | null | undefined;
  /** The language an earlier link asked for (HUB_LANGUAGE_LINK_KEY), as read. */
  storedLink?: string | null | undefined;
  /** navigator.languages, most wanted first. Read only while the browser step is on. */
  browser?: readonly string[] | undefined;
}

/**
 * The language to use: the menu's choice when it is exactly one this build has; else the link's language (the one in
 * the address before the one stored from an earlier link); else English. With `followBrowser` on (FOLLOW_BROWSER_LANGUAGE,
 * off), the first browser language the Hub has comes before English (English counts: a browser that lists English
 * first gets English).
 */
export function resolveLanguage(from: LanguageSources, built: readonly string[], followBrowser: boolean = FOLLOW_BROWSER_LANGUAGE): string {
  const has = (tag: string | null | undefined): tag is string => !!tag && built.includes(tag);
  if (has(from.stored)) return from.stored;
  const link = linkLanguage(from.link);
  if (has(link)) return link;
  if (has(from.storedLink)) return from.storedLink;
  for (const b of followBrowser ? (from.browser ?? []) : []) {
    const tag = typeof b === 'string' ? matchLanguage(b) : null;
    if (has(tag)) return tag;
  }
  return HUB_SOURCE_LANGUAGE;
}

/** Every table of one language, keyed by its English file's path under src/ ('pages/home/strings.en.json'). */
export type LanguageTables = Readonly<Record<string, StringTable>>;

let current: HubLanguage = ENGLISH;
let tables: LanguageTables | null = null;
let partly = false;
let built: readonly string[] = [HUB_SOURCE_LANGUAGE];

/**
 * Called once by app/lang-boot.ts, before any strings file is read: the language in use, its tables (null for
 * English), and the languages this build holds. An unknown tag, or a translation without tables, installs English.
 */
export function installLanguage(tag: string, its: LanguageTables | null, has: readonly string[]): void {
  const found = HUB_LANGUAGES.find((l) => l.tag === tag);
  const ok = !!found && found !== ENGLISH && !!its;
  current = ok ? found : ENGLISH;
  tables = ok ? its : null;
  partly = false;
  built = HUB_LANGUAGES.map((l) => l.tag).filter((t) => t === HUB_SOURCE_LANGUAGE || has.includes(t));
}

/** The second part of the translation in use (app/lang-boot.ts), over the first; null when it did not arrive. Nothing where the page
 *  reads in another language by now. */
export function layTables(tag: string, more: LanguageTables | null): void {
  if (!tables || current.tag !== tag) return;
  if (more) tables = { ...tables, ...more };
  else partly = true;
}

/** True where only the first part of the translation arrived: the pages' own texts read in English until the next load. */
export const languagePartly = (): boolean => partly;

/** The tag of the language in use ('en', 'fr', 'pt-BR'). */
export const hubLanguage = (): string => current.tag;
/** The locale for Intl in the language in use: `new Intl.NumberFormat(hubLocale())`. Read it when formatting, never at module load. */
export const hubLocale = (): string => current.intl;
/** The writing direction of the language in use. */
export const hubDir = (): 'ltr' | 'rtl' => current.dir;
/** The languages this build can show, in HUB_LANGUAGES order, English included. */
export const hubLanguagesBuilt = (): readonly string[] => built;

/**
 * A strings table in the language in use: the English table with every translated key laid over it, so a key the
 * translation lacks reads in English. English, or a file the translation does not have, is the table itself. Every
 * strings.en.json import goes through this (vite.config.mts hubLanguages).
 */
export function localized<T extends StringTable>(file: string, en: T): T {
  const its = tables?.[file];
  if (!its) {
    // A file the translation does not have reads in English, plural forms chosen by the English rules.
    if (tables) wholeEnglish.add(en);
    return en;
  }
  const out: Record<string, string> = { ...en, ...its };
  // Plural families (`key_one`, `key_other`, ...). One the translation holds (its `_other` is there) keeps only its
  // own forms: an English form it lacks would be picked by the language's rule and read in English mid-sentence, so
  // it goes and the translated `_other` answers. One without a translated `_other` reads in English as a whole family
  // (a lone translated form beside English ones would mix two languages: "1 fichier", "2 files"), and is marked so
  // its form is chosen by the English rules (French counts 0 as "one": "ran once" for no run at all).
  const english = new Set<string>();
  for (const key of Object.keys(en)) {
    const base = PLURAL_FORM.exec(key)?.[1];
    if (base === undefined || en[`${base}_other`] === undefined) continue;
    if (typeof its[`${base}_other`] === 'string') {
      if (its[key] === undefined) delete out[key];
      continue;
    }
    if (english.has(base)) continue;
    english.add(base);
    for (const form of PLURAL_FORMS) {
      const k = `${base}_${form}`;
      if (en[k] !== undefined) out[k] = en[k];
      else delete out[k];
    }
  }
  if (english.size > 0) Object.defineProperty(out, ENGLISH_PLURALS, { value: english });
  englishOf.set(out, en);
  return out as T;
}

/** The English tables under the translated ones. */
const englishOf = new WeakMap<object, StringTable>();

/** The English table under a strings table, for words that people at Hoody read whatever the Hub's language (a support
 *  ticket's page name). A table that is English is its own. */
export const englishTable = (table: StringTable): StringTable => englishOf.get(table) ?? table;

const PLURAL_FORMS = ['zero', 'one', 'two', 'few', 'many', 'other'] as const;
const PLURAL_FORM = /^(.+)_(?:zero|one|two|few|many|other)$/;
const ENGLISH_PLURALS = Symbol('hub.englishPlurals');
/** English tables handed out as they are for a file the language in use has no table for. */
const wholeEnglish = new WeakSet<object>();

/** Whether a plural key of a localized table reads in English (the translation lacks its family, or the whole file):
 *  its form is then chosen by the English rules, whatever the language in use. */
export function pluralReadsInEnglish(table: StringTable, key: string): boolean {
  return wholeEnglish.has(table) || (table as { [ENGLISH_PLURALS]?: ReadonlySet<string> })[ENGLISH_PLURALS]?.has(key) === true;
}

/** One text of a strings file in the language in use, when it is not English and the translation holds that key. */
export const translated = (file: string, key: string): string | undefined => tables?.[file]?.[key];

/** A value made per language on first use: `const fmt = byLocale((l) => new Intl.NumberFormat(l))`, then `fmt().format(n)`. */
export function byLocale<T>(make: (locale: string) => T): () => T {
  let made: { locale: string; value: T } | undefined;
  return () => {
    if (made?.locale !== current.intl) made = { locale: current.intl, value: make(current.intl) };
    return made.value;
  };
}

/** The `hour` option of a clock time with a day or seconds beside it, as the language itself writes a short time: "9:05 AM"
 *  in English, "09:05" in German. Asked of the language, so no list of languages is kept here. */
export const hourDigits = (locale: string): 'numeric' | '2-digit' =>
  new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: 'UTC' }).formatToParts(Date.UTC(2026, 0, 1, 9, 5)).find((p) => p.type === 'hour')?.value.length === 1 ? 'numeric' : '2-digit';

// Made on first use (a module-level byLocale call would run at load: kitpure.conformance.test.ts).
let naturalCollator: (() => Intl.Collator) | undefined;
/** The one natural order of names in the Hub's language: numeric parts by value ("web-2" < "web-10"), case and accents
 *  folded the language's way. Every kit name sort (tables, the file chooser, the model lists) uses it. */
export const compareNatural = (a: string, b: string): number =>
  (naturalCollator ??= byLocale((locale) => new Intl.Collator(locale, { numeric: true, sensitivity: 'base' })))().compare(a, b);
