// Vitest: the old address of the reservations (notices, documents, Billing's menu) with Billing and Plans both in the router, as in the
// Hub: it opens the window of orders over Plans, on the order it named, and closing the window stays on Plans.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { plansAddress } from '@kit/plansAddress';
import billing from '../billing/page';
import orders from '../billing/parts/orders/strings.en.json';
import plans from './page';

const T = { timeout: 20_000 };
const LONG = 60_000;
const open = (path: string) => renderPage(billing, { state: 'many', path, beside: [plans] });
const win = (name: string) => screen.findByRole('dialog', { name: new RegExp(name) }, T);

describe('an old address of the reservations', () => {
  it('opens the window of orders over Plans, and closing it stays there', async () => {
    const { router } = await open('/billing?view=servers&tab=reservations');
    await win(orders.title);
    expect(router.state.location.pathname).toBe('/plans');
    expect(router.state.location.search).toEqual({ order: 'all' });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(router.state.location.search).toEqual({}), T);
    expect(router.state.location.pathname).toBe('/plans');
  }, LONG);

  it('opens the order it named', async () => {
    const { router } = await open('/billing?view=servers&tab=reservations&rsel=r03');
    await win('Singapore XL');
    expect(router.state.location.pathname).toBe('/plans');
    expect(router.state.location.search).toEqual({ order: 'r03' });
  }, LONG);

  it('keeps what else it said; the machines alone open no window; in the terminal it stays with Billing', () => {
    expect(plansAddress('/billing?view=servers&tab=reservations&rsel=r03&from=%2Fnotifications')).toBe('/plans?from=%2Fnotifications&order=r03');
    expect(plansAddress('/billing?view=servers&country=SG')).toBe('/plans?country=SG');
    expect(plansAddress('/billing?view=servers&tab=reservations', true)).toBeNull();
  });
});
