// Vitest: Find a domain's "Cheapest endings" row under the popular strip. It lists the endings with the lowest first year
// (a running discount counted), cheapest first, skips the popular ones and those that renew at twice the first year,
// and is hidden while the catalogue loads or when it cannot be read, as the popular strip is.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { reply, type FixtureAnswer } from '@core';
import { resetFixtureServer } from './fixtures';
import { cheapestEndings, type Tld } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const tld = (name: string, register: number | null, renew: number, discount?: number): Tld => ({
  tld: name, registerCents: register, renewCents: renew, discount: discount === undefined ? null : { registerCents: discount },
} as unknown as Tld);

describe('cheapestEndings', () => {
  const catalogue = [
    tld('com', 1000, 1000),
    tld('aa', 900, 900),
    tld('bb', 800, 800, 500),
    tld('hh', 800, 800, 300),
    tld('cc', 300, 300),
    tld('dd', 200, 900),
    tld('ee', null, 100),
    tld('ff', 500, 500),
  ];

  it('lists the lowest first year first (a discount counted, then by name), skipping the shown and the dear renewals', () => {
    expect(cheapestEndings(catalogue, ['com'], 6).map((r) => r.tld)).toEqual(['cc', 'bb', 'ff', 'aa']);
  });

  it('keeps at most `count` and leaves out every shown ending, whatever its case', () => {
    expect(cheapestEndings(catalogue, ['CC'], 2).map((r) => r.tld)).toEqual(['bb', 'ff']);
    expect(cheapestEndings(undefined, [], 6)).toEqual([]);
  });
});

const answer = (items: unknown[]): FixtureAnswer => ({ status: 200, body: { statusCode: 200, message: 'OK', data: { items } } });
const broken: FixtureAnswer = { status: 500, body: { statusCode: 500, error: 'Internal Server Error', message: 'down' } };
const row = (name: string, register: number, renew = register, rank?: number) => ({
  tld: name, register_cents: register, renew_cents: renew, ...(rank !== undefined ? { popularity_rank: rank } : {}),
});
/** Two ranked popular endings (one the cheapest of all), seven others and one that renews dear. */
const CATALOGUE = [
  row('com', 100, 100, 1), row('net', 2000, 2000, 2),
  row('aa', 900), row('bb', 300), row('cc', 500), row('dd', 700), row('ee', 400), row('ff', 600), row('gg', 800),
  row('jump', 150, 1000),
];
/** The endings drawn as cards of the "Cheapest endings" row, in order. */
const cheapestCards = (): string[] => {
  const heading = screen.getByText(strings['find.cheapest']);
  const grid = heading.nextElementSibling;
  return [...(grid?.children ?? [])].map((card) => card.textContent?.match(/^\.[a-z]+/)?.[0] ?? '');
};

describe('Find a domain: the "Cheapest endings" row', () => {
  it('shows six cards of the cheapest first years in price order, never a popular ending or one that renews dear', async () => {
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => answer(CATALOGUE))] });
    await screen.findByText(strings['find.popular']);
    await waitFor(() => expect(screen.getByText(strings['find.cheapest'])).toBeTruthy());
    expect(cheapestCards()).toEqual(['.bb', '.ee', '.cc', '.ff', '.dd', '.gg']);
  });

  it('is hidden while the catalogue is loading', async () => {
    const never = new Promise<FixtureAnswer>(() => {});
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => never)] });
    await screen.findByText(strings['find.lead']);
    expect(screen.queryByText(strings['find.popular'])).toBeNull();
    expect(screen.queryByText(strings['find.cheapest'])).toBeNull();
  });

  it('is hidden when the catalogue cannot be read', async () => {
    let asked = 0;
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => { asked += 1; return broken; })] });
    await screen.findByText(strings['find.lead']);
    await waitFor(() => expect(asked).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 1500));
    expect(screen.queryByText(strings['find.popular'])).toBeNull();
    expect(screen.queryByText(strings['find.cheapest'])).toBeNull();
  }, 30_000);
});
