// Vitest: the popular endings follow the catalogue's ranking when it gives one: the "Popular endings" group of the price
// list names them, at the address of Find a domain and at the one of Prices (only endings on sale count). With no rank,
// both keep the page's own short list.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { reply, type FixtureAnswer } from '@core';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const answer = (items: unknown[]): FixtureAnswer => ({ status: 200, body: { statusCode: 200, message: 'OK', data: { items } } });
const row = (tld: string, rank?: number, register: number | null = 1000) => ({
  tld, register_cents: register, renew_cents: 1000, ...(rank !== undefined ? { popularity_rank: rank } : {}),
});
/** The catalogue: com unranked, two ranked endings outside the page's own list, and a ranked one not on sale. */
const ranked = () => [reply(routes.tlds, () => answer([row('com'), row('net'), row('zz', 2), row('qq', 1), row('gone', 3, null)]))];
const ids = () => [...document.querySelectorAll('tr[data-row-id]')].map((r) => r.getAttribute('data-row-id'));
/** The endings under "Popular endings" on Find a domain. */
const popularFound = () => [...document.querySelectorAll(`#domains-endings section[aria-label="${strings['prices.popular']}"] li b`)].map((b) => b.textContent?.slice(1));
/** The rows of the price list under its "Popular endings" heading, before the next group. */
const popularGroup = () => {
  const all = [...document.querySelectorAll('tr')];
  const at = all.findIndex((tr) => tr.textContent?.includes(strings['prices.popular']));
  const end = all.findIndex((tr, i) => i > at && tr.textContent?.includes(strings['prices.all']));
  return all.slice(at + 1, end < 0 ? undefined : end).map((tr) => tr.getAttribute('data-row-id')).filter(Boolean);
};

describe('the popular endings follow the catalogue ranking', () => {
  it('Prices: the "Popular endings" group holds the ranked endings on sale, not the page\'s own list', async () => {
    await renderPage(page, { path: '/domains/tlds', rules: ranked() });
    await screen.findByText('.zz');
    await waitFor(() => expect(ids().slice(0, 2).sort()).toEqual(['qq', 'zz']));
    expect(screen.getByText(strings['prices.popular'])).toBeTruthy();
    expect(popularGroup().sort()).toEqual(['qq', 'zz']);
  });

  it('Find: the list under the field shows the same ranked endings on sale (the unpriced one is skipped)', async () => {
    await renderPage(page, { path: '/domains/new', rules: ranked() });
    await screen.findByText('.zz');
    await waitFor(() => expect(popularFound().sort()).toEqual(['qq', 'zz']));
  });

  it('no rank anywhere and a popular ending not on sale: it is left out of the popular group, at both addresses', async () => {
    const unpricedCom = [reply(routes.tlds, () => answer([row('com', undefined, null), row('net'), row('zz')]))];
    await renderPage(page, { path: '/domains/tlds', rules: unpricedCom });
    await screen.findByText('.zz');
    await waitFor(() => expect(popularGroup()).toEqual(['net']));
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/new', rules: unpricedCom });
    await screen.findByText('.zz');
    await waitFor(() => expect(popularFound()).toEqual(['net']));
  });

  it('no rank anywhere: both keep the page\'s own list, com first', async () => {
    const plain = [reply(routes.tlds, () => answer([row('zz'), row('com'), row('net')]))];
    await renderPage(page, { path: '/domains/tlds', rules: plain });
    await screen.findByText('.zz');
    await waitFor(() => expect(ids()[0]).toBe('com'));
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/new', rules: plain });
    await screen.findByText('.zz');
    await waitFor(() => expect(popularFound()).toEqual(['com', 'net']));
  });
});
