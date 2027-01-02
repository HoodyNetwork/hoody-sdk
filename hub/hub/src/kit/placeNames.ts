// What a country is called, and a city that is its country too. The API names both in English; a person reads them in the
// Hub's language, and a search finds them by either name.
import { byLocale, hubLanguage, hubLocale } from './lang';

function countryIn(locale: string, code: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}
/** A country's English name from its ISO code, falling back to the code. For comparing and searching, as the API writes
 *  places in English; a person reads countryHere. */
export const countryName = (code: string): string => countryIn('en', code);
/** A country's name in the Hub's language ("Deutschland" in German), falling back to the code. */
export const countryHere = (code: string): string => countryIn(hubLocale(), code);

/** A server's country as a person reads it: in English, and without a code, the name the API gives it. */
export function landHere(name: unknown, country: unknown): string {
  const code = typeof country === 'string' ? country.trim() : '';
  return code && hubLanguage() !== 'en' ? countryHere(code) : typeof name === 'string' ? name : '';
}

/** The countries whose city bears the same name ("Singapore"). One list for showing and for searching, so a name that is
 *  shown in the Hub's language is always found by its English one too. */
const CITY_COUNTRIES = ['SG', 'LU', 'MC', 'SM', 'VA', 'DJ', 'GI', 'KW', 'PA', 'GT'] as const;

/** A server's city as a person reads it: one that is its country too in the Hub's language, any other as the API names it. */
export function cityHere(city: unknown, country: unknown): string {
  const name = typeof city === 'string' ? city.trim() : '', code = typeof country === 'string' ? country.trim().toUpperCase() : '';
  return name && CITY_COUNTRIES.some((x) => x === code) && name.toLowerCase() === countryName(code).toLowerCase() ? countryHere(code) : name;
}

/** The two names of each such city, where the Hub's language has its own. None in English. */
const namesIn = (locale: string) => CITY_COUNTRIES.map((code) => [countryIn(locale, code).toLowerCase(), countryName(code).toLowerCase()] as const).filter(([here, english]) => here !== english);
// Made on first use: a byLocale call here would run at load (kitpure.conformance.test.ts).
let pairs: (() => ReturnType<typeof namesIn>) | undefined;

/** A text a search looks through, with the other name of such a city behind it: "Singapur" is found by "Singapore" and the
 *  other way round, whichever of the two the row holds. */
export function foundByBoth(text: string): string {
  const all = (pairs ??= byLocale(namesIn))();
  if (all.length === 0 || text === '') return text;
  const low = text.toLowerCase();
  const more = all.flatMap(([here, english]) => (low.includes(here) ? [english] : low.includes(english) ? [here] : []));
  return more.length > 0 ? `${text} ${more.join(' ')}` : text;
}
