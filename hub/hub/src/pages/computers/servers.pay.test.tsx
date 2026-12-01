// Vitest: the Servers view's Pay now on an owed subscription's row opens that subscription's own pay checkout,
// closing back to the Servers view; never the bare Billing page.
// eslint-disable-next-line no-restricted-imports -- a test harness for the Servers view, not page code
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a test harness for the Servers view, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { describe, expect, it, vi } from 'vitest';
import { act, render, screen, userEvent } from '@app/testing';
import type * as OutModule from './parts/useOut';
import type { Server, Subscription } from './types';
import strings from './strings.en.json';

const spy = vi.hoisted(() => ({ pay: vi.fn(), billing: vi.fn() }));
vi.mock('./parts/useOut', async (orig) => {
  const real = await orig<typeof OutModule>();
  return { ...real, useOut: () => ({ ...real.useOut(), pay: spy.pay, billing: spy.billing }) };
});

import { ServersView } from './parts/ServersView';

const SID = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const server: Server = { id: SID, name: 'node-7', place: 'Singapore', cc: 'SG', cpu: null, ram: null, disk: null, free: false, days: 38, status: 'active', cap: null };
const owed: Subscription = { id: 's1', state: 'past_due', server_id: SID, server_name: 'node-7', paid_through: '2026-10-20T00:00:00.000Z', auto_renew: true };
const SID2 = 'dddddddddddddddddddddddd';
const server2: Server = { ...server, id: SID2, name: 'node-8' };
const mountWith = async (items: Subscription[]) => {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => <ServersView servers={[server, server2]} subs={{ items, more: false }} computers={[]} known={{ computers: true, subs: true }} loading={false} error={null} onRetry={() => {}} />,
    }),
    history: createMemoryHistory({ initialEntries: ['/computers/servers'] }),
  });
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
};

describe('Servers: Pay now on an owed subscription', () => {
  it('opens that subscription\'s pay checkout, back to the Servers view', async () => {
    const router = createRouter({
      routeTree: createRootRoute({
        component: () => (
          <ServersView servers={[server]} subs={{ items: [owed], more: false }} computers={[]} known={{ computers: true, subs: true }} loading={false} error={null} onRetry={() => {}} />
        ),
      }),
      history: createMemoryHistory({ initialEntries: ['/computers/servers'] }),
    });
    await act(async () => {
      render(
        <QueryClientProvider client={new QueryClient()}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      );
      await router.load();
    });
    await userEvent.click(await screen.findByRole('button', { name: strings['sub.payNow'] }));
    expect(spy.pay).toHaveBeenCalledTimes(1);
    expect(spy.pay).toHaveBeenCalledWith('s1', '/computers/servers');
    expect(spy.billing).not.toHaveBeenCalled();
  });

  it('two owed rows with the same server name: each Pay now pays its own row id', async () => {
    spy.pay.mockReset();
    await mountWith([{ ...owed, id: 'sA', server_id: SID }, { ...owed, id: 'sB', server_id: SID2, server_name: 'node-7' }]);
    const btns = await screen.findAllByRole('button', { name: strings['sub.payNow'] });
    expect(btns).toHaveLength(2);
    await userEvent.click(btns[1]!);
    expect(spy.pay).toHaveBeenLastCalledWith('sB', '/computers/servers');
    await userEvent.click(btns[0]!);
    expect(spy.pay).toHaveBeenLastCalledWith('sA', '/computers/servers');
  });

  it('one owed and one active with the same name: one Pay now, for the owed id', async () => {
    spy.pay.mockReset();
    await mountWith([{ ...owed, id: 'sActive', state: 'active', paid_through: '2099-01-01T00:00:00.000Z', server_id: SID }, { ...owed, id: 'sOwed', server_id: SID2, server_name: 'node-7' }]);
    const btns = await screen.findAllByRole('button', { name: strings['sub.payNow'] });
    expect(btns).toHaveLength(1);
    await userEvent.click(btns[0]!);
    expect(spy.pay).toHaveBeenCalledWith('sOwed', '/computers/servers');
  });
});
