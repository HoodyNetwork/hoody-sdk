// Vitest: Renew now names and sends only the price that was read for what it shows: a price for another number of years, or
// of the other phase (before the expiry, or in the grace period after it), counts as none, as in the checkout.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const DAY = 86_400_000;
const NAME = 'ada.dev';
const ok = (data: unknown): FixtureAnswer => ({ status: 200, body: { statusCode: 200, message: 'OK', data } });
const iso = (ms: number) => new Date(ms).toISOString();
const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key] as string);
const price = (years: number, o: Record<string, unknown> = {}) => ({
  name: NAME, action: 'renew', years, total_cents: 1699 * years, renewal_charge_cents: 1699, currency: 'USD', new_expires_at: iso(Date.now() + 365 * DAY * years),
  grace: false, https_only: false, first_year_discount: null, wallet_coverage: 'covers_term', ...o,
});

/** Opens Renew now with `answer` as the price's answer; `sent` counts the renewals that left the page. */
async function openRenew(answer: (years: number) => FixtureAnswer) {
  const sent: unknown[] = [];
  const asked: number[] = [];
  const rules = [
    reply(routes.quote, (req: FixtureRequest) => {
      const years = Number(req.query.years ?? 1);
      asked.push(years);
      return answer(years);
    }),
    reply(routes.renew, (req: FixtureRequest) => {
      sent.push(req.body);
      return { status: 409, body: { statusCode: 409, error: 'CHARGE_EXCEEDS_MAX', message: 'CHARGE_EXCEEDS_MAX' } };
    }),
  ];
  await renderPage(page, { path: `/domains/${NAME}?renewal=now`, rules: rules as never });
  const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: NAME }) }, { timeout: 20000 });
  await waitFor(() => expect(asked.length).toBeGreaterThan(0), { timeout: 20000 });
  return { dialog, sent, asked };
}

describe('Renew now takes a price only for the years it shows', () => {
  it('a price for another number of years counts as none: the button is off, names no price, and nothing is sent', async () => {
    const { dialog, sent, asked } = await openRenew((years) => ok(price(years + 1)));
    expect(asked[0]).toBe(1);
    expect(await within(dialog).findByText(strings['quote.failed'], undefined, { timeout: 20000 })).toBeInTheDocument();
    const button = within(dialog).getByRole('button', { name: strings['renew.ctaNoPrice'] });
    expect(isOff(button)).toBe(true);
    expect(within(dialog).queryByText(/\$33\.98/)).toBeNull();
    await userEvent.setup().click(button);
    expect(sent).toEqual([]);
  }, 60000);

  it('the price for the years shown is named and sent as the most to charge', async () => {
    const { dialog, sent } = await openRenew((years) => ok(price(years)));
    const button = await within(dialog).findByRole('button', { name: say('renew.cta', { price: '$16.99' }) }, { timeout: 20000 });
    await waitFor(() => expect(isOff(button)).toBe(false));
    await userEvent.setup().click(button);
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ years: 1, max_charge_cents: 1699 });
  }, 60000);

  it('a price of the other phase (the late price, before the expiry) is shown nowhere, no funds are asked for it, and Try again brings the right one', async () => {
    let late = true;
    const { dialog, sent } = await openRenew((years) => ok(price(years, late ? { grace: true, total_cents: 9900, wallet_coverage: 'covers_nothing' } : {})));
    expect(await within(dialog).findByText(strings['quote.failed'], undefined, { timeout: 20000 })).toBeInTheDocument();
    const button = within(dialog).getByRole('button', { name: strings['renew.ctaNoPrice'] });
    expect(isOff(button)).toBe(true);
    expect(within(dialog).queryByText(/\$99\.00/)).toBeNull();
    expect(within(dialog).queryByRole('link', { name: new RegExp(`^${strings['buy.addFunds']}`) })).toBeNull();
    const user = userEvent.setup();
    await user.click(button);
    expect(sent).toEqual([]);
    late = false;
    await user.click(within(dialog).getByRole('button', { name: strings.tryAgain }));
    const right = await within(dialog).findByRole('button', { name: say('renew.cta', { price: '$16.99' }) }, { timeout: 20000 });
    await waitFor(() => expect(isOff(right)).toBe(false));
  }, 60000);
});
