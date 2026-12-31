// The server panel sizes a shared plan by its plan's limits and a dedicated server by its hardware. A paid slice of a
// shared server (the API's is_vm) shows the limits of the plan version its subscription holds, in the plan cards' words,
// and none of the host's hardware (processor, its cores and threads, network, addresses), whatever the answer carries.
// A free server shows the Free plan card's facts. A bare-metal server keeps its hardware rows and has no plan limits.
// eslint-disable-next-line no-restricted-imports -- a test harness for the panel, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@core/query';
import { boot, onFetch, settle } from '@core/test/env';
import type { Server, Subscription } from '../types';
import { ServerDetailBody } from './ServerDetail';
import { planLimits, sizedByPlan } from './ServerDetail.logic';

vi.mock('./useOut', () => ({
  useOut: () => ({ billing: vi.fn(), plans: vi.fn(), has: { billing: true, buy: true }, market: () => undefined, guide: () => undefined, sshKeys: () => undefined, logsOf: () => undefined }),
}));

const SID = 'bbbbbbbbbbbbbbbbbbbbbbbb';
/** The host's hardware as GET /servers/:id sends it for a slice: what the panel must not show for a shared plan. */
const HOST_SPECS = {
  cpu: { model: 'Intel Xeon Silver 4314', cores: 16, threads: 32 },
  ram: { capacity_gb: 256 },
  disks: { config: [{ count: 2, capacity_gb: 1920, type: 'NVMe' }], total_gb: 3840, summary: '2 x 1.92 TB NVMe' },
  network: { bandwidth_mbps: 1000, bandwidth_formatted: '1 Gbps', traffic_tb: null, traffic_unlimited: true },
  additional: { ipv4_count: 1, ipv6_enabled: false },
};
const row = (server: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  id: SID,
  server_id: SID,
  is_free_tier: false,
  ...extra,
  server: { id: SID, name: 'fra-7', country: 'DE', city: 'Frankfurt', ...server },
});
const server: Server = { id: SID, name: 'fra-7', place: 'Frankfurt', cc: 'DE', cpu: null, ram: null, disk: null, free: false, days: null, status: '', cap: null, kind: 'subserver' };
/** A Plus subscription as GET /subserver-subscriptions nests its plan version. */
const plusSub: Subscription = {
  id: 'sub_fra7',
  state: 'active',
  server_id: SID,
  server_name: 'fra-7',
  plan: {
    title: 'Medium',
    price_cents_per_month: 1200,
    resources: { cpu_cores: 4, ram_gb: 8, disk_limit_gb: 80, disk_io_read_mib: 200, disk_io_write_mib: 100, network_limit_mbps: 500, max_computers: 8, snapshots_per_computer: 3, ai_multiplier: 4 },
    max_proxy_aliases: 5,
    max_bot_urls: 10,
    ai_tier: 'plus',
  },
};

/** `subs` undefined: the subscriptions are not known (the panel's own meaning of undefined). */
const mount = async (rows: unknown[], s: Server = server, { subs }: { subs: readonly Subscription[] | undefined } = { subs: [plusSub] }) => {
  onFetch((c) => (c.url.includes('/runtime') ? { status: 404, body: {} } : { status: 200, body: { data: rows } }));
  render(
    <QueryClientProvider client={queryClient}>
      <ServerDetailBody server={s} computers={[]} subs={subs} />
    </QueryClientProvider>,
  );
  await act(async () => {
    for (let i = 0; i < 20; i++) await settle();
  });
};

/** The plan limits list (a Facts list labelled with the section's title), or null. */
const limitsList = (): HTMLElement | null => document.querySelector<HTMLElement>('dl[aria-label="Plan limits"]');
/** The value of a Facts row by its label, inside one list. */
const factOf = (list: HTMLElement, label: string): string | null => {
  const dt = [...list.querySelectorAll('dt')].find((x) => x.textContent === label);
  return dt?.nextElementSibling?.textContent ?? null;
};

/** No row or word of the host's hardware anywhere in the panel. */
const expectNoHostHardware = () => {
  const text = document.body.textContent ?? '';
  expect(text).not.toMatch(/Xeon|Processor|threads|Machine|Hardware|Addresses|IPv4|1 Gbps|unmetered|NVMe|256\sGB|Disks/);
};

beforeEach(() => {
  boot();
  queryClient.clear();
});

describe('server panel: a shared plan is sized by its plan limits', () => {
  it('a paid Plus slice shows its plan limits in the plan cards words, and no host hardware', async () => {
    await mount([row({ is_vm: true, kvm_supported: false, specs: HOST_SPECS })]);
    expect(await screen.findByRole('heading', { name: 'Plan limits' })).toBeInTheDocument();
    expect(screen.getByText('What the Medium plan gives this server.')).toBeInTheDocument();
    const list = limitsList()!;
    expect(list).not.toBeNull();
    const labels = [...list.querySelectorAll('dt')].map((x) => x.textContent);
    // The plan card order: Computers first, then the server and its network, the AI allowance last.
    expect(labels).toEqual(['Computers', 'vCPU', 'Memory', 'Disk', 'Disk speed', 'Network', 'Snapshots per computer', 'Custom computer URLs', 'Bot links', 'Hoody AI']);
    expect(factOf(list, 'Computers')).toBe('8');
    expect(factOf(list, 'vCPU')).toBe('4');
    expect(factOf(list, 'Memory')).toBe('8\u00a0GB');
    expect(factOf(list, 'Disk')).toBe('80\u00a0GB');
    expect(factOf(list, 'Disk speed')).toBe('200 MiB/s read, 100 MiB/s write');
    expect(factOf(list, 'Network')).toBe('Up to 500 Mbit/s');
    expect(factOf(list, 'Hoody AI')).toBe('Plus 4×');
    expectNoHostHardware();
    // What stays: the place, the kind and what the plan allows.
    expect(screen.getByText('Shared hardware')).toBeInTheDocument();
    expect(screen.getByText('Allowed to run VMs')).toBeInTheDocument();
  });

  it('a slice whose kind only the list row says (subserver) is sized by its plan too', async () => {
    await mount([row({ specs: HOST_SPECS })]);
    expect(await screen.findByRole('heading', { name: 'Plan limits' })).toBeInTheDocument();
    expectNoHostHardware();
  });

  it('a paid slice whose subscriptions are not known yet says so, and still shows no host hardware', async () => {
    await mount([row({ is_vm: true, specs: HOST_SPECS })], server, { subs: undefined });
    expect(await screen.findByText("The plan's limits can't be shown right now.")).toBeInTheDocument();
    expect(limitsList()).toBeNull();
    expectNoHostHardware();
  });

  it('a free server shows the Free plan card facts (its computers, its network limit, Free AI) and no hardware', async () => {
    await mount(
      [row({ is_vm: true, computer_capacity: { used: 1, max: 4 }, specs: { cpu_cores: 4, ram_gb: 8, disk_gb: 160 } }, { is_free_tier: true, network_limit_mbps: 10 })],
      { ...server, free: true, kind: 'free' },
      { subs: [] },
    );
    expect(await screen.findByText('What the Free plan gives this server.')).toBeInTheDocument();
    const list = limitsList()!;
    expect(factOf(list, 'Computers')).toBe('4');
    expect(factOf(list, 'Network')).toBe('Up to 10 Mbit/s');
    expect(factOf(list, 'Hoody AI')).toBe('Free');
    expect(screen.queryByText('Hardware')).toBeNull();
    expect(screen.queryByText(/4 vCPU/)).toBeNull();
  });

  it('a bare-metal server keeps its hardware and has no plan limits', async () => {
    await mount(
      [row({ is_vm: false, model: 'Example 1U', specs: { ...HOST_SPECS, cpu: { model: 'AMD EPYC 7763', cores: 64, threads: 128 } } }, { status: 'active', remaining_days: 30 })],
      { ...server, kind: 'metal', status: 'active', days: 30 },
      { subs: [] },
    );
    expect(await screen.findByText(/AMD EPYC 7763 \(64 cores, 128 threads\)/)).toBeInTheDocument();
    expect(screen.getByText('Processor')).toBeInTheDocument();
    expect(screen.getByText('Hardware')).toBeInTheDocument();
    expect(screen.getByText('Machine')).toBeInTheDocument();
    // The speed of its network and its traffic.
    expect(screen.getByText(/\d\s?Gbit\/s.*unmetered traffic/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Plan limits' })).toBeNull();
  });
});

describe('sizedByPlan and planLimits', () => {
  it('decides from the API flags, then the row kind; never a name', () => {
    expect(sizedByPlan(true, { isVm: false }, 'metal')).toBe(true);
    expect(sizedByPlan(false, { isVm: true }, 'metal')).toBe(true);
    expect(sizedByPlan(false, { isVm: false }, 'subserver')).toBe(false);
    expect(sizedByPlan(false, { isVm: null }, 'subserver')).toBe(true);
    expect(sizedByPlan(false, null, 'subserver')).toBe(true);
    expect(sizedByPlan(false, null, 'metal')).toBe(false);
    expect(sizedByPlan(false, null, null)).toBe(false);
    expect(sizedByPlan(false, null, undefined)).toBe(false);
  });

  it('reads the plan version with core planFacts, Computers first, and its tier', () => {
    const l = planLimits({ free: false, cap: null, plan: plusSub.plan });
    expect(l?.facts.map((x) => x.id)).toEqual(['computers', 'cores', 'ram', 'disk', 'io', 'net', 'snapshots', 'aliases', 'boturls', 'ai']);
    expect(l?.tier).toBe('plus');
    expect(planLimits({ free: false, cap: null, plan: undefined })).toBeNull();
    expect(planLimits({ free: false, cap: null, plan: { title: 'Medium' } })).toBeNull();
    expect(planLimits({ free: false, cap: null, plan: { ai_tier: 'gold', resources: { cpu_cores: -1 } } })).toBeNull();
    expect(planLimits({ free: true, cap: null, plan: plusSub.plan })).toEqual({ facts: [], tier: 'free' });
    expect(planLimits({ free: true, cap: { max: 3 }, plan: null, netLimitMbps: 0 })).toEqual({ facts: [{ id: 'computers', value: 3 }], tier: 'free' });
  });
});
