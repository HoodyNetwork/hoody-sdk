// The computers page (Servers, the n12 panel) over its fixtures: Extend rental shows for n12 when its row names its own
// bare-metal rental, active or on hold (states serverExtend, serverExtendHold), never on the default rows (no rental of
// their own), and pressing it goes to the billing page's Extend rental for that rental, closing back to the panel.
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import detail from './parts/ServerDetail.strings.en.json';

const T = { timeout: 20000 };
const PATH = '/computers/servers?server=n12';
const button = () => screen.queryByRole('button', { name: detail['sd.extend'] });
/** Renewal and billing is a fold: it opens by itself only when something there needs the person. */
const openBilling = async () => {
  const fold = await screen.findByRole('button', { name: new RegExp(`^${detail['sd.billing']}`) }, T);
  if (fold.getAttribute('aria-expanded') !== 'true') await userEvent.click(fold);
};

describe('Extend rental from the Servers panel', { timeout: 90_000 }, () => {
  for (const state of ['serverExtend', 'serverExtendHold']) {
    it(`${state}: shown, and it opens the rental's Extend rental on the billing page`, async () => {
      const { router } = await renderPage(page, { state, path: PATH });
      await openBilling();
      const b = await screen.findByRole('button', { name: detail['sd.extend'] }, T);
      await userEvent.click(b);
      await waitFor(() => expect(router.state.location.href).toContain('extend=7e0000000000000000000012'), T);
      expect(router.state.location.href).toContain('/billing');
    });
  }
  it('the default rows (no rental of their own): not shown', async () => {
    await renderPage(page, { path: PATH });
    await openBilling();
    expect(button()).toBeNull();
  });
});
