// Vitest: the endings on offer under the search of Find a domain, and the two ways without buying one.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, type FixtureAnswer } from '@core';
import { resetFixtureServer } from './fixtures';
import page from './page';
import words from './parts/endings.strings.en.json';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const ok = (data: unknown): FixtureAnswer => ({ status: 200, body: { statusCode: 200, message: 'OK', data } });
const DAY = 86_400_000;
const tld = (t: string, o: Record<string, unknown> = {}) => ({
  tld: t, modes: ['own_name'], currency: 'USD', register_cents: 1000, renew_cents: 1000, post_expiry_renew_cents: 1000, restore_cents: 9999,
  first_year_discount: null, grace_days: 40, redemption_days: 30, min_years: 1, max_years: 10, https_only: false, ...o,
});
const offer = (cents: number, list: number) => ({ register_cents: cents, list_register_cents: list, ends_at: new Date(Date.now() + 20 * DAY).toISOString() });
const LIST = [
  tld('com', { register_cents: 1899, renew_cents: 1899 }), tld('dev'), tld('page', { register_cents: 1299, renew_cents: 1299, first_year_discount: offer(399, 1299) }),
  tld('shop', { register_cents: 3999, renew_cents: 3999, first_year_discount: offer(299, 3999) }), tld('zz', { min_years: 2 }), tld('off', { register_cents: null }),
];
const open = (path = '/domains/new', items: unknown[] = LIST) => renderPage(page, { path, rules: [reply(routes.tlds, () => ok({ items }))] });
const row = (ending: string) => screen.findByRole('button', { name: new RegExp(`^\\.${ending}\\b`) });
const box = () => screen.getByRole<HTMLInputElement>('textbox', { name: strings['find.names'] });
const endings = () => within(document.getElementById('domains-endings')!).getAllByRole('button').map((b) => /^\.[a-z]+/.exec(b.textContent ?? '')?.[0]);

describe('the endings on offer', () => {
  it('popular ones, then the rest with the offers first; one that is not on sale is left out', async () => {
    await open();
    await row('com');
    expect(endings()).toEqual(['.com', '.dev', '.page', '.shop', '.zz']);
  });
  it('one price where both years cost the same, both where they differ, and the least term', async () => {
    await open();
    expect((await row('com')).textContent).toBe(`.com$18.99${words.year}`);
    const shop = (await row('shop')).textContent!;
    expect(shop).toContain('$2.99');
    expect(shop).toContain('then $39.99 a year');
    expect(shop).toContain('until ');
    // $2.99 in place of $39.99: how much, never rounded up. The cheapest one has its own sign.
    expect(shop).toContain(strings['price.lowest']);
    expect((await row('page')).textContent).toContain('69% off');
    expect((await row('zz')).textContent).toContain('2 years minimum');
  });
  it('Cheapest first year sorts them by price', async () => {
    await open();
    await row('com');
    await userEvent.click(screen.getByRole('button', { name: /^Endings:/ }));
    await userEvent.click(await screen.findByRole('menuitemradio', { name: strings['find.endings.cheapest'] }));
    await waitFor(() => expect(endings()[0]).toBe('.shop'));
    expect(endings().at(-1)).toBe('.com');
  });
});

describe('a press on an ending', () => {
  it('puts it into the field with the cursor before it, checks nothing, and marks its row', async () => {
    await open();
    await userEvent.click(await row('dev'));
    expect(box().value).toBe('.dev');
    await waitFor(() => expect(document.activeElement).toBe(box()));
    expect(box().selectionStart).toBe(0);
    expect((await row('dev')).getAttribute('aria-pressed')).toBe('true');
    // Longer than the pause after which a name typed is checked.
    await new Promise((r) => setTimeout(r, 700));
    expect(document.getElementById('domains-results')).toBeNull();
  });
  it('takes the name out of a whole address, never its www', async () => {
    await open();
    await row('dev');
    await userEvent.type(box(), 'www.example.com');
    await userEvent.click(await row('dev'));
    expect(box().value).toBe('example.dev');
  });
  it('Check then asks for a name', async () => {
    await open();
    await userEvent.click(await row('dev'));
    await userEvent.click(screen.getByRole('button', { name: strings['find.check'] }));
    expect(await screen.findByText(strings['find.problem.none'])).toBeTruthy();
  });
});

describe('without buying one', () => {
  it('a domain registered elsewhere opens New address at its three steps', async () => {
    await open();
    const way = await screen.findByRole('link', { name: new RegExp(strings['own.title']) });
    expect(way.getAttribute('href')).toContain('/domains?add=own');
    cleanup();
    await open('/domains?add=own');
    const dialog = await screen.findByRole('dialog', { name: strings['adr.new'] });
    expect(within(dialog).getByText(strings['own.1'])).toBeTruthy();
  });
});
