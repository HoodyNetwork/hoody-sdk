// The plans on the Servers page: each card has its own figures, its price once and one button that opens its order, in the
// catalogue's order. The page's one comparison stands below them, never inside a card.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import words from './lineup/strings.en.json';
import page from './page';
import strings from './strings.en.json';

const fx = vi.hoisted(() => ({ plans: [] as unknown[] }));
vi.mock('./data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  usePlans: () => ({ data: fx.plans, isPending: false, isError: false, error: null, refetch: () => undefined }),
}));

const SLOW = 60_000;
const res = { cpu_cores: 2, ram_gb: 4, disk_limit_gb: 60, disk_io_read_mib: 400, disk_io_write_mib: 400, network_limit_mbps: 500, max_computers: 7, snapshots_per_computer: 9, ai_multiplier: 4 };
const plan = (id: string, title: string, sort: number, over: Record<string, unknown> = {}, r: Record<string, unknown> = {}) => ({
  id: `${id}-v1`, family_id: id, price_cents_per_month: 1000 + sort, hold_days: 7, ai_tier: 'plus', sort_order: sort, max_proxy_aliases: 6, max_bot_urls: 3,
  text: { title, type_label: 'Shared server', description: `${title} is for trying things out.` },
  ...over, resources: { ...res, ...r },
});
const card = (name: string) => screen.findByRole('region', { name }, { timeout: 15_000 });
const lines = (el: HTMLElement) => within(el).getAllByRole('listitem').map((x) => (x.textContent ?? '').replace(/\s+/g, ' '));
const get = (name: string) => words.get.replace('{{name}}', name);

beforeEach(() => {
  fx.plans = [plan('fam-b', 'Beta', 2, { ai_tier: 'pro' }, { cpu_cores: 8, ram_gb: 32 }), plan('fam-a', 'Alpha', 1)];
});

describe('the plan cards', () => {
  it('given out of order they follow the catalogue, each with its own figures in the same order', async () => {
    await renderPage(page, { path: '/billing?view=plans' });
    const [a, b] = [await card('Alpha'), await card('Beta')];
    // Only what is on sale: Free is none of the columns, also for who has it.
    expect([...document.querySelectorAll('[data-plan-id]')].map((x) => x.getAttribute('aria-label'))).toEqual(['Alpha', 'Beta']);
    expect(lines(a)[1]).toMatch(/^2 vCPU · 4 GB /);
    expect(lines(b)[1]).toMatch(/^8 vCPU · 32 GB /);
    expect(lines(a)[2]).toBe(lines(b)[2]);
  }, SLOW);

  it('one price, one button, and no catalogue description', async () => {
    await renderPage(page, { path: '/billing?view=plans' });
    const b = await card('Beta');
    expect(b.textContent?.match(/\$10\.02/g)).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: get('Beta') })).toEqual([within(b).getByRole('button', { name: get('Beta') })]);
    expect(screen.queryByText('Beta is for trying things out.')).toBeNull();
  }, SLOW);

  it('the comparison is the page\'s one table and stands outside the cards', async () => {
    await renderPage(page, { path: '/billing?view=plans' });
    const table = await screen.findByRole('table', { name: /^Compare Alpha, Beta/ }, { timeout: 15_000 });
    expect(screen.getAllByRole('table')).toEqual([table]);
    expect(table.closest('[data-plan-id]')).toBeNull();
  }, SLOW);

  it('its button opens the order of exactly that plan', async () => {
    const { router } = await renderPage(page, { path: '/billing?view=plans' });
    await userEvent.click(within(await card('Beta')).getByRole('button', { name: get('Beta') }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'buy', plan: 'fam-b-v1' }), { timeout: 15_000 });
  }, SLOW);
});

it('the AI wording names no limit: only the tier and multiple', () => {
  for (const k of ['plans.includedAi', 'plans.aiTierMult', 'plans.aiMultStandard'] as const) {
    expect(strings[k]).not.toMatch(/token|request|credit|limit|\d/i);
  }
});
