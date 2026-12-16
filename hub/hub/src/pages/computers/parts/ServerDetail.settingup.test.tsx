// The server panel of a paid plan that is still being set up. Its server takes no computer yet and reports its room as
// 0 of 0, which reads as full anywhere else. The plan cannot be changed while it is set up, so the panel's billing
// facts offer no "Get more room" for it; the same room on a plan that is running does.
// eslint-disable-next-line no-restricted-imports -- a test harness for the panel, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@core/query';
import { boot, onFetch, settle } from '@core/test/env';
import type { Server, Subscription } from '../types';
import { ServerDetailBody } from './ServerDetail';
import detail from './ServerDetail.strings.en.json';
import strings from '../strings.en.json';

vi.mock('./useOut', () => ({
  useOut: () => ({ billing: vi.fn(), plans: vi.fn(), has: { billing: true, buy: true }, market: () => undefined, guide: () => undefined, sshKeys: () => undefined, logsOf: () => undefined }),
}));

const SID = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const NO_ROOM = { used: 0, max: 0 };
/** GET /servers/:id for the plan's server: a slice that reports no room yet. */
const row = { id: SID, server_id: SID, is_free_tier: false, server: { id: SID, name: 'fra-7', country: 'DE', city: 'Frankfurt', is_vm: true, computer_capacity: NO_ROOM } };
const server: Server = { id: SID, name: 'fra-7', place: 'Frankfurt', cc: 'DE', cpu: null, ram: null, disk: null, free: false, days: null, status: '', cap: NO_ROOM, kind: 'subserver' };
const sub = (state: string): Subscription => ({
  id: 'sub_fra7',
  state,
  server_id: SID,
  server_name: 'fra-7',
  plan: { title: 'Medium', price_cents_per_month: 1200, resources: { cpu_cores: 4, ram_gb: 8, disk_limit_gb: 80, max_computers: 8 } },
});
const upgrade = () => screen.queryByRole('link', { name: new RegExp(strings['srv.upgrade']) });

const mount = async (state: string) => {
  onFetch((c) => (c.url.includes('/runtime') ? { status: 404, body: {} } : { status: 200, body: { data: [row] } }));
  render(
    <QueryClientProvider client={queryClient}>
      <ServerDetailBody server={server} computers={[]} subs={[sub(state)]} />
    </QueryClientProvider>,
  );
  await act(async () => {
    for (let i = 0; i < 20; i++) await settle();
  });
  // The billing facts are in (the upgrade sits under them).
  await screen.findByRole('button', { name: detail['sd.billingOpen'] });
};

beforeEach(() => {
  boot();
  queryClient.clear();
});

describe('the upgrade offer on a plan that reports no room (0 of 0)', () => {
  it('a plan still being set up is not offered more room', async () => {
    await mount('provisioning');
    expect(upgrade()).toBeNull();
  });

  it('the control: a running plan with that room is full, and is offered more room', async () => {
    await mount('active');
    expect(upgrade()).toHaveAttribute('data-upgrade', 'full');
  });
});
