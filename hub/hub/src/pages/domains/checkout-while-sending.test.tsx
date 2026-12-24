// Vitest: the checkout while its order is on its way, and the price read again meanwhile finds a short wallet and another
// agreement. Nothing of what was just sent changes under the person: the tick stays, and no line leads away to Add funds.
// Once the order was answered, the other agreement is asked, and exactly one order was sent.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { invalidate } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const LONG = { timeout: 20000 };
const NAME = 'ada-studio.com';
const FIRST = 'https://example.com/domain-registration-agreement';
const OTHER = 'https://example.com/another-agreement';

describe('an order on its way', () => {
  it('keeps the agreement it was sent with and leads nowhere; answered, the other agreement is asked', async () => {
    const at = { url: FIRST, coverage: 'covers_term' };
    const sent: unknown[] = [];
    let answer: (a: FixtureAnswer) => void = () => {};
    const { router } = await renderPage(page, {
      path: `/domains/new?quote=${NAME}`,
      rules: [
        reply(routes.quote, () => ({
          status: 200,
          body: { statusCode: 200, message: 'OK', data: {
            action: 'register', name: NAME, years: 1, currency: 'USD', total_cents: 1899, renewal_charge_cents: 1899, new_expires_at: '2027-12-22T00:00:00.000Z',
            https_only: false, first_year_discount: null, wallet_coverage: at.coverage, agreement_url: at.url,
          } },
        })),
        reply(routes.register, (req: FixtureRequest) => {
          sent.push(req.body);
          return new Promise<FixtureAnswer>((res) => { answer = res; });
        }),
      ],
    });
    const dialog = await screen.findByRole('dialog', { name: `Buy ${NAME}` }, LONG);
    const box = await within(dialog).findByRole('checkbox', { name: new RegExp(`^${strings['buy.agree'].slice(0, 20)}`) }, LONG);
    await waitFor(() => expect(box).toBeEnabled(), LONG);
    const user = userEvent.setup();
    await user.click(box);
    await user.click(await within(dialog).findByRole('button', { name: `Buy ${NAME} for $18.99` }, LONG));
    await waitFor(() => expect(sent).toHaveLength(1), LONG);

    at.url = OTHER;
    at.coverage = 'covers_nothing';
    await act(async () => { await invalidate(['quote']); });
    const link = () => within(dialog).getByRole('link', { name: new RegExp(`^${strings['agreement.words']}`) });
    await waitFor(() => expect(link()).toHaveAttribute('href', OTHER), LONG);
    expect(box).toBeChecked();
    expect(within(dialog).queryByRole('button', { name: strings['buy.off.wallet'] })).toBeNull();
    expect(router.state.location.pathname).toBe('/domains/new');

    await act(async () => { answer({ status: 402, body: { statusCode: 402, error: 'INSUFFICIENT_BALANCE', message: 'INSUFFICIENT_BALANCE' } }); });
    await waitFor(() => expect(box).not.toBeChecked(), LONG);
    expect(sent).toHaveLength(1);
  }, 60000);
});
