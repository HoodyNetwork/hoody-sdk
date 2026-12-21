// Servers > Subscriptions: Pay now is the kit row action of an owed subscription
// (DataTable actions, inline), not a column of its own: the table has no Actions column, the button sits in the row's
// actions, an active subscription offers none, and the press goes to Billing.
// eslint-disable-next-line no-restricted-imports -- a test harness for the Servers view, not page code
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a test harness for the Servers view, not page code
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { describe, expect, it } from 'vitest';
import { act, render, screen, userEvent, within } from '@app/testing';
import { interpolate } from '@kit';
import type { Subscription } from './types';
import { ServersView } from './parts/ServersView';
import strings from './strings.en.json';

const owed: Subscription = { id: 's1', state: 'past_due', server_name: 'node-7', server_id: '5e0000000000000000000007', server_display_name: 'Bright Lynx', paid_through: '2026-10-20T00:00:00.000Z', auto_renew: true };
const paid: Subscription = { id: 's2', state: 'active', server_name: 'node-8', server_id: '5e0000000000000000000012', server_display_name: 'Swift Otter', paid_through: '2026-12-20T00:00:00.000Z', auto_renew: true };

async function servers(subs: Subscription[]) {
  const root = createRootRoute();
  const view = createRoute({
    getParentRoute: () => root,
    path: '/computers/servers',
    component: () => <ServersView servers={[]} subs={{ items: subs, more: false }} computers={[]} known={{ computers: true, subs: true }} loading={false} error={null} onRetry={() => {}} />,
  });
  const billing = createRoute({ getParentRoute: () => root, path: '/billing', component: () => <p>billing page</p> });
  const router = createRouter({ routeTree: root.addChildren([view, billing]), history: createMemoryHistory({ initialEntries: ['/computers/servers'] }) });
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
  return router;
}

const subsTable = () => screen.getByRole('table', { name: strings['srv.subs'] });

describe('Servers subscriptions: Pay now is a row action', () => {
  it('has no Actions column; the owed row holds Pay now among its row actions, the active row none', async () => {
    await servers([owed, paid]);
    await screen.findByText('Bright Lynx');
    const table = subsTable();
    expect(within(table).queryByRole('columnheader', { name: strings['srv.col.action'] })).toBeNull();
    const pay = within(table).getAllByRole('button', { name: strings['sub.payNow'] });
    expect(pay).toHaveLength(1);
    expect(pay[0]!.closest('[data-row-actions]')).not.toBeNull();
    expect(pay[0]!.closest('tr')).toHaveTextContent('Bright Lynx');
  });

  it('Pay now goes to Billing', async () => {
    const router = await servers([owed]);
    await screen.findByText('Bright Lynx');
    await userEvent.click(within(subsTable()).getByRole('button', { name: strings['sub.payNow'] }));
    await screen.findByText('billing page');
    expect(router.state.location.pathname).toBe('/billing');
  });
});

// An owed row renews nothing on its past paid_through date (Pay now starts a new month from the day it is paid): its
// Renews cell says since when it is unpaid, as Billing does, with the plan's monthly price when the answer carries it.
describe('Servers subscriptions: an owed row says since when it is unpaid', () => {
  it('overdue and unpaid hold say "Unpaid since", with the monthly price or without it; the active row keeps its renewal date', async () => {
    const held: Subscription = { id: 's3', state: 'held', server_name: 'node-9', paid_through: '2026-10-20T00:00:00.000Z', delete_at: '2026-10-27T00:00:00.000Z', auto_renew: true, plan: { title: 'Small', price_cents_per_month: 1500 } };
    await servers([owed, paid, held]);
    await screen.findByText('Bright Lynx');
    const table = subsTable();
    const cell = (name: string) => within(table).getByText(name).closest('tr')!;
    expect(cell('Bright Lynx')).toHaveTextContent(interpolate(strings['sub.unpaidSince'], { date: 'Oct 20, 2026' }));
    expect(cell('Small')).toHaveTextContent(interpolate(strings['sub.unpaidSincePrice'], { date: 'Oct 20, 2026', price: '$15.00' }));
    expect(cell('Swift Otter')).toHaveTextContent(interpolate(strings['sub.renews'], { date: 'Dec 20, 2026' }));
    expect(within(table).queryByText(interpolate(strings['sub.renews'], { date: 'Oct 20, 2026' }))).toBeNull();
  });
});
