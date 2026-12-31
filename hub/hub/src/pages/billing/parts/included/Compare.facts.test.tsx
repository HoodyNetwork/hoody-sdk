// The open comparison of the Servers page says only what was read: no number of a machine without one whole read of the
// market, "Not listed" in words beside a dash that means "No", and nothing at all while the plans are read or failed.
import { renderPage, screen, userEvent, within } from '@app/testing';
import { listingRules } from '@core';
import { beforeEach, expect, it, vi } from 'vitest';
import lineup from '../../lineup/strings.en.json';
import page from '../../page';
import { bareFacts } from '../../plans-next';
import type * as Market from '../../servers/data';
import { listings } from '../../servers/fixtures';
import words from './strings.en.json';

const fx = vi.hoisted(() => ({ plans: [] as unknown[], pending: false, error: false, paired: true, refetch: 0 }));
vi.mock('../../data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  usePlans: () => ({
    data: fx.pending || fx.error ? undefined : fx.plans,
    isPending: fx.pending,
    isError: fx.error,
    error: fx.error ? new Error('read failed') : null,
    refetch: () => { fx.refetch += 1; },
  }),
}));
vi.mock('../../servers/data', async (orig) => {
  const actual = await orig<typeof Market>();
  // One and the same answer at every render, as the real read keeps it.
  let read: { listings: typeof listings; failed: [] } | null = null;
  return { ...actual, usePairedListings: () => ({ ...actual.usePairedListings(), data: (read ??= { listings, failed: [] }), paired: fx.paired }) };
});

const T = { timeout: 15_000 };
const plan = (id: string, title: string, sort: number, cents: number, resources: Record<string, unknown> = {}) => ({
  id: `${id}-v1`, family_id: id, price_cents_per_month: cents, hold_days: 7, ai_tier: 'plus', sort_order: sort, max_proxy_aliases: 6, max_bot_urls: 3,
  text: { title, type_label: 'Shared server' },
  resources: { cpu_cores: 2, ram_gb: 4, disk_limit_gb: 60, disk_io_read_mib: 400, disk_io_write_mib: 400, network_limit_mbps: 500, max_computers: 7, snapshots_per_computer: 9, ai_multiplier: 4, ...resources },
});
beforeEach(() => {
  Object.assign(fx, { plans: [plan('fam-a', 'Alpha', 1, 1300, { snapshots_per_computer: undefined }), plan('fam-b', 'Beta', 2, 3750)], pending: false, error: false, paired: true, refetch: 0 });
});

/** The table with the cards' own figures shown too. */
async function whole(): Promise<HTMLElement> {
  await renderPage(page, { path: '/billing?view=plans' });
  const all = await screen.findByRole('table', { name: /^Compare Alpha/ }, T);
  await userEvent.click(within(all).getByRole('button', { name: words['cards.show'] }));
  return all;
}
const cells = (all: HTMLElement, label: string) => within(within(all).getByRole('row', { name: new RegExp(`^${label}`) })).getAllByRole('cell');

it('without one whole read of the market no figure of a machine is shown, and its head has no price', async () => {
  fx.paired = false;
  const all = await whole();
  expect(within(all).getByRole('columnheader', { name: new RegExp(words.bare) }).textContent).not.toMatch(/\d/);
  for (const label of [words.cores, words.ram, words.disk]) expect(cells(all, label).at(-1)).toHaveTextContent(new RegExp(`^${words.unread}$`));
});

it("a machine's network says the smallest speed of the listings, from; without a read of the market it is all one's own", async () => {
  const least = bareFacts({ listings, failed: [] })?.netMbps?.[0];
  expect(least).toBeTruthy();
  expect(cells(await whole(), words.net).at(-1)?.textContent).toBe(`${words.from} ${listingRules.bandwidthLine(least!)}`);
});

it('without one whole read of the market the network names no speed', async () => {
  fx.paired = false;
  expect(cells(await whole(), words.net).at(-1)?.textContent).toBe(words['hardware.whole']);
});

it('names the cores of a plan vCPU and never those of a whole machine', async () => {
  const of = cells(await whole(), words.cores);
  expect(of[0]).toHaveTextContent(/^2 vCPU$/);
  expect(of[1]).toHaveTextContent(/^2 vCPU$/);
  expect(of.at(-1)).toHaveTextContent(/^from \d+$/);
});

it('a figure a plan does not give is "Not listed" in words; only what it does not have is the dash named "No"', async () => {
  const all = await whole();
  const snaps = cells(all, words.snaps);
  expect(snaps[0]).toHaveTextContent(new RegExp(`^${words.unread}$`));
  expect(within(snaps[0]!).queryByLabelText(words.no)).toBeNull();
  expect(snaps[1]).toHaveTextContent('9');
  const vms = cells(all, words.vms);
  expect(within(vms[0]!).getByLabelText(words.no)).toBeInTheDocument();
  expect(vms[0]).not.toHaveTextContent(words.unread);
});

it('while the plans are read the page says so and compares nothing', async () => {
  fx.pending = true;
  await renderPage(page, { path: '/billing?view=plans' });
  expect(await screen.findByLabelText(lineup.loading, {}, T)).toBeInTheDocument();
  expect(screen.queryByRole('table', { name: /^Compare / })).toBeNull();
});

it('a failed read of the plans compares nothing, and Try again reads them again', async () => {
  fx.error = true;
  await renderPage(page, { path: '/billing?view=plans' });
  const said = await screen.findByText(lineup['part.plans'], {}, T);
  expect(said).toBeInTheDocument();
  expect(screen.queryByRole('table', { name: /^Compare / })).toBeNull();
  const before = fx.refetch;
  await userEvent.click(screen.getAllByRole('button', { name: lineup['have.again'] })[0]!);
  expect(fx.refetch).toBeGreaterThan(before);
});
