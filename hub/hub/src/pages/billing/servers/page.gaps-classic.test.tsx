// Vitest: a delivered order's "Open this server", in the window of orders that the old address of the reservations opens: with
// Computers hidden in this load there is no button (it could go nowhere); served, it opens Computers on that server
// inside the Hub.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as Kit from '@kit';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import page from '../page';
import orders from '../parts/orders/strings.en.json';
import strings from './strings.en.json';

const T = { timeout: 20_000 };

const hidden = new Set<string>();
vi.mock('@kit', async (orig) => {
  const kit = await orig<typeof Kit>();
  return { ...kit, usePageLink: (id: string) => (hidden.has(id) ? null : kit.usePageLink(id)) };
});
afterEach(() => hidden.clear());

describe('View computers on this server', () => {
  it('Computers hidden: no button', async () => {
    hidden.add('computers');
    await renderPage(page, { state: 'many', path: '/billing?view=servers&tab=reservations&rsel=r03' });
    // The delivered section is drawn (its server fact), and it has no button.
    await screen.findAllByText(strings['res.detail.delivered'], {}, T);
    expect(screen.queryByRole('button', { name: orders.open })).toBeNull();
  }, 40_000);

  it('Computers served: the button opens Computers on that server inside the Hub', async () => {
    const { router } = await renderPage(page, { state: 'many', path: '/billing?view=servers&tab=reservations&rsel=r03' });
    await userEvent.click(await screen.findByRole('button', { name: orders.open }, T));
    await waitFor(() => expect(router.state.location.pathname).toBe('/computers/servers'), T);
    expect((router.state.location.search as Record<string, unknown>).server).toBeTruthy();
  }, 40_000);
});
