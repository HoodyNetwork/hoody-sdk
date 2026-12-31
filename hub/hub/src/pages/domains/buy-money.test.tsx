// Buying a domain: every line with an amount, word for word, in every state that shows one. The expected lines
// are written out here, never worked out from the page's own code: a changed amount or sentence fails.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { linesOf, moneyLinesOf } from '@app/testing.lines';
import { reply } from '@core';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';

afterEach(() => { cleanup(); resetFixtureServer(); });

const quote = (over: Record<string, unknown>) =>
  reply(routes.quote, () => ({
    status: 200,
    body: { statusCode: 200, message: 'OK', data: {
      action: 'register', name: 'ada-studio.com', years: 1, currency: 'USD', total_cents: 1899, renewal_charge_cents: 1899, new_expires_at: '2027-12-22T00:00:00.000Z',
      https_only: false, first_year_discount: null, wallet_coverage: 'covers_term', ...over,
    } },
  }));

const foot = (name: string, price: string, reason = 'Accept the agreement first.') => `Cancel Buy ${name} for ${price} ${reason}`;
const COVERS = 'Your wallet: Covers this price';

describe('buy a domain: the amounts of the review', () => {
  const CASES: [name: string, domain: string, opts: { state?: string; rules?: unknown[] }, money: string[], says: string[]][] = [
    ['the wallet covers it', 'ada-studio.com', {}, ['You pay now $18.99', 'Then each year $18.99', 'Renew after expiry: $18.99', foot('ada-studio.com', '$18.99')], [COVERS]],
    ['a cheap first year, a much higher renewal', 'ada-labs.shop', {}, [
      'You pay now $2.99', 'Offer until <date>, normally $39.99', 'Then each year $39.99', 'Renew after expiry: $39.99', foot('ada-labs.shop', '$2.99'),
    ], [COVERS]],
    // A short wallet is said first, under the term, and only there.
    ['two years at least, the wallet is short', 'ada-studio.ai', {}, [
      "Your wallet Paid funds don't cover $139.98 yet.", 'You pay now $139.98', 'Then each year $69.99', 'Renews every 2 years: $139.98', 'Renew after expiry: $69.99',
      foot('ada-studio.ai', '$139.98', 'Add funds first.'),
    ], []],
    ['the wallet is short', 'ada-studio.com', { state: 'walletShort' }, [
      "Your wallet Paid funds don't cover $18.99 yet.", 'You pay now $18.99', 'Then each year $18.99', 'Renew after expiry: $18.99', foot('ada-studio.com', '$18.99', 'Add funds first.'),
    ], []],
    ['the wallet is not known', 'ada-studio.com', { rules: [quote({ wallet_coverage: 'unknown' })] }, [
      'You pay now $18.99', 'Then each year $18.99', 'Renew after expiry: $18.99', foot('ada-studio.com', '$18.99'),
    ], ['Your wallet: Unknown']],
    ['another renewal price', 'ada-studio.com', { rules: [quote({ renewal_charge_cents: 2099 })] }, [
      'You pay now $18.99', 'Then each year $20.99', 'Renew after expiry: $18.99', foot('ada-studio.com', '$18.99'),
    ], [COVERS]],
    ['the renewal price is not known', 'ada-studio.com', { rules: [quote({ renewal_charge_cents: null })] }, [
      'You pay now $18.99', 'Renew after expiry: $18.99', foot('ada-studio.com', '$18.99'),
    ], [COVERS, 'Then each year Not available yet']],
  ];
  it.each(CASES)('%s', async (_name, domain, { state, rules }, money, says) => {
    await renderPage(page, { path: `/domains/new?quote=${domain}`, ...(state ? { state } : {}), ...(rules ? { rules: rules as never } : {}) });
    const dialog = await screen.findByRole('dialog', { name: `Buy ${domain}` }, { timeout: 20000 });
    await userEvent.setup().click(await within(dialog).findByRole('button', { name: 'If you renew late' }, { timeout: 20000 }));
    await waitFor(() => expect(moneyLinesOf(dialog)).toEqual(money), { timeout: 10000 });
    expect(linesOf(dialog)).toEqual(expect.arrayContaining(says));
  }, 60_000);
});
