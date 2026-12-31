// How a place is written, on the page and for a screen reader: the city first, then the region or the country.
import { asCode, countryFlag } from '../format';
import { hubLocale } from '../lang';
import { makeT } from '../strings';
import strings from './placeWords.strings.en.json';

/** "Frankfurt, Germany", with the comma of the Hub's language: Arabic writes its own, also after a city in Latin letters. */
export const cityAndCountry = (city: string, country: string): string => `${city}${hubLocale().startsWith('ar') ? '،' : ','} ${country}`;

/** A server's place as the API gives it. */
export interface PlaceFacts {
  city?: unknown;
  /** Free text: mostly the state's own name ("Virginia", "Quebec"), at times the country's code or a code like "us-east". */
  region?: unknown;
  /** An ISO 3166 alpha-2 code, or its flag. */
  country?: unknown;
  /** The country as the API writes it: English, at times an older name ("Czech Republic"). Only compared, never shown. */
  country_name?: unknown;
}

type Side = 'east' | 'west';
/** The states and the cities in the United States where servers stand, and the side each is on. One that is not here is not
 *  guessed: it keeps the country's name. */
const STATES: Readonly<Record<string, Side>> = { virginia: 'east', va: 'east', oregon: 'west', or: 'west' };
const CITIES: Readonly<Record<string, Side>> = { ashburn: 'east', 'vint hill': 'east', hillsboro: 'west' };
/** A region that only repeats the country, so the city has to tell the side. */
const NO_STATE = ['', 'us', 'usa', 'united states'];

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const plain = (x: string): string => ` ${x.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()} `;
/** Do these words name the place already, as words of their own: "Denver lab" says Denver, "Jerome" does not say Rome. */
export const says = (words: string, place: string): boolean => plain(place).trim() !== '' && plain(words).includes(plain(place));
/** What `beside` does not say yet of a place in words ("Ashburn, US East"): the whole, its city, the rest, or ''. */
export function unsaid(place: string, beside: string): string {
  const [, city = '', land = ''] = /^(.+)[,،]\s*([^,،]+)$/.exec(place) ?? [];
  if (says(beside, city)) return says(beside, land) ? '' : land;
  if (says(beside, land)) return city;
  return says(beside, place) ? '' : place;
}
function countryIn(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

function sideOf(region: string, city: string): Side | undefined {
  const coded = /^us[\s_-]*(east|west)(?![a-z])/i.exec(region)?.[1]?.toLowerCase();
  if (coded === 'east' || coded === 'west') return coded;
  const [table, key] = NO_STATE.includes(region.toLowerCase()) ? [CITIES, city.toLowerCase()] : [STATES, region.toLowerCase()];
  return Object.hasOwn(table, key) ? table[key] : undefined;
}

/** The country, or its side where servers stand on two: only the United States. Any other region says less to most people
 *  than the country does, so it is not shown. */
function wider(code: string, region: string, city: string): string {
  const side = code === 'US' ? sideOf(region, city) : undefined;
  if (!side) return countryIn(code, hubLocale());
  const t = makeT(strings);
  return side === 'east' ? t('us.east') : t('us.west');
}

/** Where a server's city is not given, one that the words beside it name tells the side as well: the one that stands first, for a
 *  person's own name behind it can hold another. */
function knownCityIn(words: string): string {
  const at = (c: string): number => plain(words).indexOf(plain(c));
  return Object.keys(CITIES).filter((c) => at(c) >= 0).sort((a, b) => at(a) - at(b))[0] ?? '';
}

/** Where a server stands: "Ashburn, US East", "Frankfurt, Germany", "Singapore". What is not known is left out; '' for nothing.
 *  `beside`: the words that stand next to it (a server's name, its city). What they say is not said again: beside
 *  "Ashburn" it is "US East", beside "Singapore" nothing. */
export function placeLine({ city: rawCity, region, country, country_name }: PlaceFacts, beside = ''): string {
  const city = text(rawCity);
  const citySaid = says(beside, city);
  const given = asCode(country);
  const code = countryFlag(given) ? String(given).toUpperCase() : '';
  if (!code) return citySaid ? '' : city;
  const land = wider(code, text(region), city || knownCityIn(beside));
  const whole = countryIn(code, hubLocale()), inEnglish = countryIn(code, 'en');
  // The API writes a country in English, also beside a Hub in another language, and nobody writes "SAR China" behind Hong Kong.
  const landSaid = [land, ...(land === whole ? [inEnglish, inEnglish.replace(/ SAR China$/, ''), text(country_name)] : [])].some((x) => says(beside, x));
  // A city its country's name holds ("Singapore", "Hong Kong SAR China") is said once, in the Hub's language.
  if (!city || [land, whole, inEnglish].some((x) => says(x, city))) return landSaid || citySaid ? '' : land;
  if (citySaid) return landSaid ? '' : land;
  return landSaid ? city : cityAndCountry(city, land);
}

/** What a flag says beside words that name a server, a computer or a city ("Ashburn · Vivid Hawk"): "US East", "Germany",
 *  '' where the words say that too. For a caller that has only those words and the country. */
export const placeBeside = (words: string, country: unknown): string => placeLine({ country }, words);
