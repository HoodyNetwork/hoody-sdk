import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, type FixtureAnswer } from '@core';
import { resetFixtureServer } from './fixtures';
import { firstYearCents, lowestFirstYear, type Price } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const answer = (items: unknown[]): FixtureAnswer => ({ status: 200, body: { statusCode: 200, message: 'OK', data: { items } } });
const winner = () => screen.getByText(strings['price.lowest']).closest('tr')!;
const ids = () => [...document.querySelectorAll('tr[data-row-id]')].map((r) => r.getAttribute('data-row-id'));

async function check(names: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByRole('textbox', { name: strings['find.names'] }), names);
  await user.click(screen.getByRole('button', { name: strings['find.check'] }));
}

describe('Lowest first year', () => {
  it('compares cents including zero, ignores unknowns, and gives one mark for a tie only when there is a dearer choice', () => {
    const rate = (registerCents: number | null): Price => ({ registerCents, renewCents: 1000, discount: null });
    const free = rate(0);
    const cheap = rate(100);
    expect(firstYearCents(null)).toBeNull();
    expect(lowestFirstYear([rate(null), free, rate(0), cheap], (p) => p)).toBe(free);
    expect(lowestFirstYear([rate(null), cheap], (p) => p)).toBeUndefined();
    expect(lowestFirstYear([cheap, rate(100)], (p) => p)).toBeUndefined();
  });

  it('compares only the popular cards, using the annual charge for a two-year minimum and spelling out a higher renewal', async () => {
    const rules = [reply(routes.tlds, () => answer([
      { tld: 'com', register_cents: 1500, renew_cents: 1500 },
      { tld: 'ai', register_cents: 1000, renew_cents: 3000, min_years: 2 },
      { tld: 'xyz', register_cents: 199, renew_cents: 1499 },
    ]))];
    await renderPage(page, { path: '/domains/new', rules });
    const mark = await screen.findByText(strings['price.lowestPopular']);
    // The mark is a tag, and its words stand in a span of their own: the card is what holds the tag.
    expect(mark.closest('[data-hx-tag]')?.parentElement?.textContent).toContain('.ai');
    expect(screen.getByText('$10.00 first year')).toBeTruthy();
    expect(screen.getByText('Renews at $30.00 / yr')).toBeTruthy();
    expect(screen.getByText('2 years minimum')).toBeTruthy();
  });

  // A name typed alone is checked under the first endings by itself (com, net, org, ai, dev, app, xyz, me here): the
  // cheapest available first year among those answers is marked and put first; a full name is checked as typed.
  it('puts the cheapest available first year of a name typed alone first, marked, with its normal renewal', async () => {
    await renderPage(page, { path: '/domains/new' });
    await screen.findByText('.dev');
    await check('ada-labs');
    await waitFor(() => expect(screen.queryAllByText(strings['find.checking'])).toHaveLength(0), { timeout: 10000 });
    await waitFor(() => expect(ids()[0]).toBe('ada-labs.xyz'), { timeout: 10000 });
    expect(screen.getByText('2 years minimum')).toBeTruthy();
    expect(winner().textContent).toContain('ada-labs.xyz');
    expect(within(winner()).getByText('$1.99')).toBeTruthy();
    expect(within(winner()).getByText('$14.99')).toBeTruthy();
  });

  it('ignores premium and taken quotes even if they carry a lower price', async () => {
    const item = (tld: string, status: string, fee: number) => ({
      name: `ada-labs.${tld}`, status, price: { currency: 'USD', register_cents: fee, renew_cents: fee },
    });
    const rules = [reply(routes.check, () => answer([
      item('xyz', 'premium', 1), item('shop', 'taken', 2), item('dev', 'available', 300), item('org', 'available', 200),
    ]))];
    await renderPage(page, { path: '/domains/new', rules });
    await check('ada-labs.xyz ada-labs.shop ada-labs.dev ada-labs.org');
    await screen.findByText(strings['check.status.premium']);
    expect(winner().textContent).toContain('ada-labs.org');
    expect(screen.queryByText('$0.01')).toBeNull();
  });

  it('toggles between popular groups and discount-aware price order, retaining one highlight', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/domains/tlds' });
    await screen.findByText('.xyz');
    expect(ids()[0]).toBe('com');
    expect(winner().textContent).toContain('.xyz');
    const toggle = () => screen.getByRole('switch', { name: strings['prices.cheapest'] });
    await user.click(toggle());
    await waitFor(() => expect(ids().slice(0, 3)).toEqual(['xyz', 'shop', 'cloud']));
    expect(winner().textContent).toContain('$1.99');
    expect(winner().textContent).toContain('$14.99');
    await user.click(toggle());
    await waitFor(() => expect(ids()[0]).toBe('com'));
    expect(winner().textContent).toContain('.xyz');
  });

  it('recalculates within the filtered catalogue and removes the label for a single match', async () => {
    await renderPage(page, { path: '/domains/tlds?offer=no' });
    await screen.findByText('.page');
    expect(winner().textContent).toContain('.page');
    const user = userEvent.setup();
    await user.type(screen.getByPlaceholderText('Search'), 'dev');
    await waitFor(() => expect(ids()).toEqual(['dev']));
    expect(screen.queryByText(strings['price.lowest'])).toBeNull();
  });
});
