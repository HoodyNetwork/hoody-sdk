// Vitest: the owned server's Disks row on a whole machine with two drives or more carries one info tip about RAID 0 (the
// default for dedicated servers) with a link to a new support ticket for RAID 1, prefilled with this server. A slice, a
// free server or one drive gets no tip. The real core over a fake fetch, as ServerDetail.test.tsx.
// eslint-disable-next-line no-restricted-imports -- a test harness for the panel, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a test harness for the panel: React Aria's links through the router, as the app's
import { RouterProvider as AriaRouterProvider } from 'react-aria-components';
// eslint-disable-next-line no-restricted-imports -- a test harness for the panel, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import userEvent from '@testing-library/user-event';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@core/query';
import { boot, onFetch, settle } from '@core/test/env';
import { interpolate } from '@kit';
import type { Server } from '../types';
import { ServerDetailBody } from './ServerDetail';
import detail from './ServerDetail.strings.en.json';
import { resetPrefillForTests, takePrefill } from '../../support/links';

vi.mock('./useOut', () => ({
  useOut: () => ({ billing: vi.fn(), plans: vi.fn(), pay: vi.fn(), has: { billing: true, buy: true }, market: () => undefined, guide: () => undefined, sshKeys: () => undefined, logsOf: () => undefined }),
}));

const SID = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const RID = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const NVME_PAIR = { config: [{ count: 2, capacity_gb: 512, type: 'NVMe', interface: 'PCIe' }], total_gb: 1024 };
const row = (server: Record<string, unknown> = {}, o: Record<string, unknown> = {}) => ({
  id: RID,
  status: 'active',
  rental_end: '2026-12-01T00:00:00.000Z',
  amount: '70.00',
  remaining_days: 38,
  server_id: SID,
  is_free_tier: false,
  server: {
    id: SID,
    name: 'node-7',
    country: 'SG',
    city: 'Singapore',
    is_vm: false,
    specs: { cpu: { model: 'AMD EPYC 7763', cores: 64, threads: 128 }, ram: { capacity_gb: 256 }, disks: NVME_PAIR },
    ...server,
  },
  ...o,
});
const server: Server = { id: SID, name: 'node-7', place: 'Singapore', cc: 'SG', cpu: null, ram: null, disk: null, free: false, days: 38, status: 'active', cap: null };
const about = `About ${detail['sd.raid.subject']}`;
const SSD = 'reliable';

/** The panel inside a router (its links go through it), over the rows `rows`. */
async function mount(rows: unknown[], s: Server = server) {
  onFetch((c) => (c.url.includes('/runtime') ? { status: 404, body: {} } : { status: 200, body: { data: rows } }));
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <AriaRouterProvider navigate={(href) => void router.navigate({ href } as never)}>
          <ServerDetailBody server={s} computers={[]} subs={[]} />
        </AriaRouterProvider>
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/computers/servers'] }),
  });
  await act(async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
    for (let i = 0; i < 20; i++) await settle();
  });
  return router;
}

beforeEach(() => {
  boot();
  queryClient.clear();
  resetPrefillForTests();
});

describe('RAID 0 on an owned dedicated server', () => {
  it('the Disks row keeps its words and adds one info button; the tip says RAID 0 is the default and links to a ticket', async () => {
    const router = await mount([row()]);
    const value = (await screen.findByText(detail['sd.disks'])).nextElementSibling as HTMLElement;
    // The page keeps number and unit on one line; the ticket below has plain spaces.
    expect(value.textContent).toContain('2 × 512\u00a0GB NVMe');
    const user = userEvent.setup();
    await user.click(within(value).getByRole('button', { name: about }));
    const d = await screen.findByRole('dialog', { name: about });
    expect(within(d).getByText(interpolate(detail['sd.raid.tip.solid.pair'], { kinds: 'NVMe' }))).toBeTruthy();
    const link = within(d).getByRole('link', { name: detail['sd.raid.ask'] });
    await user.click(link);
    await waitFor(() => expect(router.state.location.href).toBe('/support?new=1'));
    const p = takePrefill();
    const reference = 'Server · Singapore · 64 cores · 256 GB · node-7 · bbbb…bbbb';
    expect(p).toEqual({
      category: 'servers',
      subject: interpolate(detail['sd.raid.ticket.subject'], { server: reference }),
      body: interpolate(detail['sd.raid.ticket.body'], { server: reference, machine: 'AMD EPYC 7763 · 2 × 512 GB NVMe · Singapore' }),
    });
    // The server's own name, literally, in the subject and the first sentence.
    expect(p?.subject).toContain('node-7');
    expect((p?.body ?? '').split('.')[0]).toContain('node-7');
  });

  it('an HDD among the drives: no SSD and NVMe sentence', async () => {
    await mount([row({ specs: { disks: { config: [{ count: 2, capacity_gb: 512, type: 'NVMe' }, { count: 2, capacity_gb: 8192, type: 'HDD' }] } } })]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: about }));
    const d = await screen.findByRole('dialog', { name: about });
    expect(within(d).getByText(detail['sd.raid.tip'])).toBeTruthy();
    expect(within(d).queryByText(SSD, { exact: false })).toBeNull();
  });

  it('a slice, a free server, a machine that does not say, one drive or an ended rental: no tip (beside a current one that has it)', async () => {
    await mount([row()]);
    expect(await screen.findByRole('button', { name: about })).toBeTruthy();
    for (const r of [
      row({}, { status: 'terminated' }),
      row({}, { status: 'expired' }),
      row({ is_vm: true }),
      row({ is_vm: undefined }),
      row({ specs: { disks: { config: [{ count: 1, capacity_gb: 512, type: 'NVMe' }] } } }),
      row({}, { is_free_tier: true }),
    ]) {
      cleanup();
      queryClient.clear();
      await mount([r], { ...server, free: r.is_free_tier === true });
      await screen.findByText(detail['sd.about']);
      expect(screen.queryByRole('button', { name: about })).toBeNull();
    }
  });
});
