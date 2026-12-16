// Add funds left from a domain's checkout or renewal, then a payment at a
// provider: the payment-return band's Continue goes back to that domain drawer (core's resume record, kind 'domain').
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

describe('the payment-return band continues a domain checkout', () => {
  it('a verified credit with a domain checkout waiting: Continue with ada-studio.com opens that checkout', async () => {
    const { router } = await renderPage(page, { state: 'return-received-domain', path: '/billing?view=wallet' });
    const go = await screen.findByRole('button', { name: strings['ret.backToDomain'].replace('{{name}}', 'ada-studio.com') }, { timeout: 10_000 });
    await userEvent.click(go);
    await waitFor(() => expect(router.state.location.pathname).toBe('/domains/new'));
    expect(router.state.location.search).toMatchObject({ quote: 'ada-studio.com', co: '1-1-new' });
  });
});
