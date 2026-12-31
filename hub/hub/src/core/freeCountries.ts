// freeCountries.ts: the countries whose residents can get the Free plan, as the API publishes them (no account needed).
//
// Contract, in plain words:
//   - useFreeCountries(): `codes` holds the two-letter codes. Where the API has no list (null) or no such address yet (404), they are
//     Hoody's own, FREE_COUNTRIES; a list from the API always wins. undefined: not read yet, or it could not be read (no connection,
//     503): the page then says nothing about countries.
//   - The list says where Free is offered. It never says where this person lives, and it is no reason for one account (that is
//     FreePlanStatus.closedBy, core/setup.ts): no page marks a country in it.
import { useQuery } from '@tanstack/react-query';
import { api, type HubError } from './api';
import { capture, snapshot, type Ctx } from './ctx';
import { prefix, useCore } from './query';
import { defineRoute } from './routes';
import { reply, type FixtureRule } from './transport';

export const freeCountriesRoute = defineRoute<{ data?: { countries?: unknown } | null }>({ method: 'GET', path: '/public/free-plan-countries', scope: 'base' });

/** Hoody's own list: the US, Canada, the 27 of the EU, the UK, Switzerland, Norway, Iceland, Australia, New Zealand, Japan, South Korea, Singapore. */
export const FREE_COUNTRIES: readonly string[] = [
  'AT', 'AU', 'BE', 'BG', 'CA', 'CH', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GB', 'GR', 'HR', 'HU', 'IE', 'IS', 'IT', 'JP', 'KR', 'LT', 'LU', 'LV', 'MT', 'NL', 'NO',
  'NZ', 'PL', 'PT', 'RO', 'SE', 'SG', 'SI', 'SK', 'US',
];

const HOUR = 3_600_000;
const isCode = (x: unknown): x is string => typeof x === 'string' && /^[A-Z]{2}$/.test(x);

/** The codes of an answer; FREE_COUNTRIES where it has none (null). Anything else is no answer. */
export function countriesOf(answer: { data?: { countries?: unknown } | null } | null | undefined): readonly string[] {
  const list = answer?.data?.countries;
  if (list === null) return FREE_COUNTRIES;
  if (!Array.isArray(list) || !list.length || !list.every(isCode)) throw { kind: 'unavailable', status: 0, code: 'UNAVAILABLE' } as HubError;
  return [...new Set(list)];
}

async function read(ctx: Ctx, signal: AbortSignal): Promise<readonly string[]> {
  try {
    return countriesOf(await api(freeCountriesRoute, { ctx, signal, timeoutMs: 15_000 }));
  } catch (e) {
    // An API from before this address.
    if ((e as HubError | null)?.status === 404) return FREE_COUNTRIES;
    throw e;
  }
}

export function useFreeCountries(enabled = true): { codes: readonly string[] | undefined; /** The first answer is on its way. */ pending: boolean } {
  useCore();
  const q = useQuery<readonly string[], HubError>({
    queryKey: [...prefix(snapshot()), freeCountriesRoute.id], queryFn: ({ signal }) => read(capture(), signal),
    enabled, staleTime: HOUR, retry: false, refetchOnWindowFocus: false,
  });
  return { codes: q.data, pending: enabled && q.isPending };
}

/** For samples and tests. null: the API has no list. */
export const freeCountriesFixture = (codes: readonly string[] | null = FREE_COUNTRIES): FixtureRule =>
  reply(freeCountriesRoute, { status: 200, body: { statusCode: 200, data: { countries: codes } } });
