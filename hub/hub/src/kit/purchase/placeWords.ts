// How a city and its country are written together, on the page and for a screen reader.
import { hubLocale } from '../lang';

/** "Frankfurt, Germany", with the comma of the Hub's language: Arabic writes its own, also after a city in Latin letters. */
export const cityAndCountry = (city: string, country: string): string => `${city}${hubLocale().startsWith('ar') ? '،' : ','} ${country}`;
