// Vitest: the popular endings follow the catalogue's ranking when it gives one: Find a domain's strip and the Prices
// page's "Popular endings" group name the same endings (only endings on sale count). With no rank, both keep the
// page's own short list.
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
/** An ending shown as a card of Find's popular strip: the grid under its heading (the drawing beside the field and the
 *  "Cheapest endings" row also write endings: not counted). */
const inStrip = (ending: string): boolean => {
  const grid = screen.getByText(strings['find.popular']).closest('div')?.nextElementSibling;
  return [...(grid?.children ?? [])].some((card) => card.textContent?.startsWith(ending) === true);
};
/** The rows of the Prices page under its "Popular endings" heading, before the next group. */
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

  it('Find: the strip shows the same ranked endings on sale (the unpriced one is skipped)', async () => {
    await renderPage(page, { path: '/domains/new', rules: ranked() });
    await screen.findByText(strings['find.popular']);
    await waitFor(() => expect(inStrip('.qq')).toBe(true));
    expect(inStrip('.zz')).toBe(true);
    expect(inStrip('.gone')).toBe(false);
    expect(inStrip('.com')).toBe(false);
  });

  it('no rank anywhere and a popular ending not on sale: Prices leaves it out of the popular group, as Find\'s strip does', async () => {
    const unpricedCom = [reply(routes.tlds, () => answer([row('com', undefined, null), row('net'), row('zz')]))];
    await renderPage(page, { path: '/domains/tlds', rules: unpricedCom });
    await screen.findByText('.zz');
    await waitFor(() => expect(popularGroup()).toEqual(['net']));
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/new', rules: unpricedCom });
    await screen.findByText(strings['find.popular']);
    await waitFor(() => expect(inStrip('.net')).toBe(true));
    expect(inStrip('.com')).toBe(false);
  });

  it('no rank anywhere: both keep the page\'s own list (com first on Prices, .com in the strip)', async () => {
    const plain = [reply(routes.tlds, () => answer([row('zz'), row('com'), row('net')]))];
    await renderPage(page, { path: '/domains/tlds', rules: plain });
    await screen.findByText('.zz');
    await waitFor(() => expect(ids()[0]).toBe('com'));
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/new', rules: plain });
    await screen.findByText(strings['find.popular']);
    await waitFor(() => expect(inStrip('.com')).toBe(true));
    expect(inStrip('.zz')).toBe(false);
  });
});
