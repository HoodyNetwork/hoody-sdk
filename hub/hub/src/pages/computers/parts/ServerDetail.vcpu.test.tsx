// The server detail panel's Hardware row counts cores by the hardware: a whole machine counts its own dedicated cores,
// and its CPU model line keeps "cores, threads". A server whose kind nothing says keeps the plain "cores". A slice of a
// shared server (the facts say is_vm, or the row's kind) and a free slice have no Hardware row at all: they are sized by
// their plan's limits (ServerDetail.plan.test.tsx).
// eslint-disable-next-line no-restricted-imports -- a test harness for the panel, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@core/query';
import { boot, onFetch, settle } from '@core/test/env';
import type { Server } from '../types';
import { ServerDetailBody } from './ServerDetail';

vi.mock('./useOut', () => ({
  useOut: () => ({ billing: vi.fn(), plans: vi.fn(), has: { billing: true, buy: true }, market: () => undefined, guide: () => undefined, sshKeys: () => undefined, logsOf: () => undefined }),
}));

const SID = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const row = (server: Record<string, unknown>, free = false) => ({
  id: 'aaaaaaaaaaaaaaaaaaaaaaaa', status: 'active', remaining_days: 38, server_id: SID, is_free_tier: free,
  server: { id: SID, name: 'node-7', country: 'SG', city: 'Singapore', ...server },
});
const server: Server = { id: SID, name: 'node-7', place: 'Singapore', cc: 'SG', cpu: null, ram: null, disk: null, free: false, days: 38, status: 'active', cap: null };
const mount = async (rows: unknown[], s: Server = server) => {
  onFetch((c) => (c.url.includes('/runtime') ? { status: 404, body: {} } : { status: 200, body: { data: rows } }));
  render(
    <QueryClientProvider client={queryClient}>
      <ServerDetailBody server={s} computers={[]} subs={[]} />
    </QueryClientProvider>,
  );
  await act(async () => {
    for (let i = 0; i < 20; i++) await settle();
  });
};

beforeEach(() => {
  boot();
  queryClient.clear();
});

describe('server detail: cores by hardware', () => {
  it('a slice of a shared host (is_vm) has no Hardware row: its plan sizes it', async () => {
    await mount([row({ is_vm: true, specs: { cpu_cores: 8, ram_gb: 32, disk_gb: 500 } })]);
    expect(await screen.findByRole('heading', { name: 'Plan limits' })).toBeInTheDocument();
    expect(screen.queryByText('Hardware')).toBeNull();
    expect(screen.queryByText(/8 vCPU|\b8 cores\b|32 GB RAM/)).toBeNull();
  });

  it('a free slice has no Hardware row: the Free plan sizes it', async () => {
    await mount([row({ specs: { cpu_cores: 2, ram_gb: 4 } }, true)], { ...server, free: true });
    expect(await screen.findByRole('heading', { name: 'Plan limits' })).toBeInTheDocument();
    expect(screen.queryByText('Hardware')).toBeNull();
    expect(screen.queryByText(/2 vCPU|4 GB RAM/)).toBeNull();
  });

  it('a whole machine (is_vm false) counts its own dedicated cores, and its CPU model line keeps cores and threads', async () => {
    await mount([row({ is_vm: false, specs: { cpu: { model: 'AMD EPYC 7763', cores: 64, threads: 128 }, ram: { capacity_gb: 256 } } })]);
    expect(await screen.findByText(/^64 dedicated cores · 256 GB RAM$/)).toBeInTheDocument();
    expect(screen.getByText(/AMD EPYC 7763 \(64 cores, 128 threads\)/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/vCPU/);
  });

  it('the Servers row kind decides while the facts do not say (subserver: sized by its plan, no Hardware row)', async () => {
    await mount([row({ specs: { cpu_cores: 4 } })], { ...server, kind: 'subserver' });
    expect(await screen.findByRole('heading', { name: 'Plan limits' })).toBeInTheDocument();
    expect(screen.queryByText(/^4 vCPU$/)).toBeNull();
  });

  it('a server whose kind nothing says keeps the plain cores', async () => {
    await mount([row({ specs: { cpu_cores: 4 } })], { ...server, kind: null });
    expect(await screen.findByText(/^4 cores$/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/vCPU|dedicated/);
  });
});
