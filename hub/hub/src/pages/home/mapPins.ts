// Where a computer is pinned on the Welcome's world map, in percent of the map (x from the west edge, y from the top).
// The list gives a server's country and city: a city this table knows is pinned where it is (the server's site); a
// city it does not know, or none, falls back to a main city of that country, so the pin still shows the server's
// region. A country neither table holds has no pin (the card is drawn without one).

export interface MapPlace {
  x: number;
  y: number;
}

type Site = readonly [lon: number, lat: number];

/** The server sites' cities, by "CC/city" (city lower case, without accents): the regions servers are placed in. */
const CITIES: ReadonlyMap<string, Site> = new Map<string, Site>([
  ['AU/sydney', [151.21, -33.87]],
  ['BR/sao paulo', [-46.63, -23.55]],
  ['CA/beauharnois', [-73.87, 45.31]],
  ['CA/toronto', [-79.38, 43.65]],
  ['DE/falkenstein', [12.37, 50.48]],
  ['DE/frankfurt', [8.68, 50.11]],
  ['DE/frankfurt am main', [8.68, 50.11]],
  ['DE/limburg', [8.06, 50.38]],
  ['DE/nuremberg', [11.08, 49.45]],
  ['FI/helsinki', [24.94, 60.17]],
  ['FR/gravelines', [2.13, 50.99]],
  ['FR/paris', [2.35, 48.86]],
  ['FR/roubaix', [3.17, 50.69]],
  ['FR/strasbourg', [7.75, 48.58]],
  ['GB/erith', [0.18, 51.48]],
  ['GB/london', [-0.13, 51.51]],
  ['IN/mumbai', [72.88, 19.08]],
  ['JP/tokyo', [139.69, 35.68]],
  ['NL/amsterdam', [4.9, 52.37]],
  ['NL/naaldwijk', [4.21, 51.99]],
  ['NO/oslo', [10.75, 59.91]],
  ['PL/warsaw', [21.01, 52.23]],
  ['SE/stockholm', [18.07, 59.33]],
  ['SG/singapore', [103.82, 1.35]],
  ['US/ashburn', [-77.49, 39.04]],
  ['US/hillsboro', [-122.99, 45.52]],
  ['US/new york', [-74.01, 40.71]],
  ['US/st. louis', [-90.2, 38.63]],
]);

/** A main city of each country, for a server whose city the list does not give or the table above does not hold. */
const COUNTRIES: ReadonlyMap<string, Site> = new Map<string, Site>([
  ['AU', [151.2, -33.9]],
  ['BR', [-46.6, -23.6]],
  ['CA', [-79.4, 43.7]],
  ['CH', [8.5, 47.4]],
  ['DE', [8.7, 50.1]],
  ['ES', [-3.7, 40.4]],
  ['FI', [24.9, 60.2]],
  ['FR', [2.4, 48.9]],
  ['GB', [-0.1, 51.5]],
  ['HK', [114.2, 22.3]],
  ['IE', [-6.3, 53.3]],
  ['IN', [72.9, 19.1]],
  ['IT', [9.2, 45.5]],
  ['JP', [139.7, 35.7]],
  ['KR', [127.0, 37.6]],
  ['NL', [4.9, 52.4]],
  ['NO', [10.8, 59.9]],
  ['PL', [21.0, 52.2]],
  ['SE', [18.1, 59.3]],
  ['SG', [103.8, 1.35]],
  ['US', [-77.5, 39.0]],
]);

// The map's projection: longitude is linear over the width; latitude is linear too, the equator 58 % down.
const EQUATOR = 58.03;
const PER_DEGREE = 0.6806;
const round = (n: number): number => Math.round(n * 10) / 10;

/** A city as the table keys it: trimmed, lower case, accents and repeated spaces dropped ("São Paulo" → "sao paulo"). */
function cityKey(city: string): string {
  return city.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * The place of a server on the map, from its country code (ISO 3166 alpha-2, either case) and, when the list gives it,
 * its city. Undefined for a country neither table holds, or no country: the card shows with no pin.
 */
export function mapPlaceOf(country: string | undefined, city?: string): MapPlace | undefined {
  const code = typeof country === 'string' ? country.trim().toUpperCase() : '';
  if (!/^[A-Z]{2}$/.test(code)) return undefined;
  const site = (typeof city === 'string' && city.trim() ? CITIES.get(`${code}/${cityKey(city)}`) : undefined) ?? COUNTRIES.get(code);
  if (!site) return undefined;
  return { x: round(((site[0] + 180) / 360) * 100), y: round(EQUATOR - site[1] * PER_DEGREE) };
}

/** The country codes the fallback table holds. */
export const MAP_COUNTRIES: readonly string[] = [...COUNTRIES.keys()];
/** The cities the site table holds, as [country, city]. */
export const MAP_CITIES: readonly (readonly [string, string])[] = [...CITIES.keys()].map((k) => k.split('/') as [string, string]);
