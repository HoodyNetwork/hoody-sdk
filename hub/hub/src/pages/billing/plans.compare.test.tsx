// Plans: each plan card shows its 4-figure hardware strip (vCPU, Memory, Disk, Network), included limits,
// live regions with room, price and single action. Compare plans below is the page's one table.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const fx = vi.hoisted(() => ({ plans: [] as unknown[], subs: null as unknown[] | null }));
vi.mock('./data', async (orig) => {
  const o = await orig<Record<string, unknown>>();
  const realSubs = o.useSubs as () => unknown;
  return {
    ...o,
    usePlans: () => ({ data: fx.plans, isPending: false, isError: false, refetch: () => undefined }),
    useSubs: () => (fx.subs ? { data: { subs: fx.subs, partial: null }, isPending: false, isError: false, refetch: () => undefined } : realSubs()),
  };
});

const res = { cpu_cores: 2, ram_gb: 4, disk_limit_gb: 60, disk_io_read_mib: 400, disk_io_write_mib: 400, network_limit_mbps: 500, max_computers: 3, snapshots_per_computer: 3, ai_multiplier: 4 };
const plan = (id: string, title: string, sort: number, over: Record<string, unknown> = {}, r: Record<string, unknown> = {}) => ({
  id: `${id}-v1`, family_id: id, price_cents_per_month: 1000 + sort, hold_days: 7, ai_tier: 'plus', sort_order: sort, max_proxy_aliases: 6, max_bot_urls: 3,
  text: { title, type_label: 'Shared server', description: `${title} is for trying things out.` },
  ...over, resources: { ...res, ...r },
});
const column = (name: string) => screen.getByRole('group', { name });
const specRows = (name: string) =>
  [...column(name).querySelectorAll('dl > div')].map((d) => [d.querySelector('dt')?.textContent ?? '', d.querySelector('dd')?.textContent ?? '']);
const planCards = () => [...document.querySelectorAll<HTMLElement>('[data-section="plans"] [data-plan-id]')];

beforeEach(() => {
  fx.subs = null;
  fx.plans = [plan('fam-a', 'Alpha', 1, { ai_tier: 'free', max_bot_urls: 0 }, { ai_multiplier: 1, snapshots_per_computer: undefined }), plan('fam-b', 'Beta', 2)];
});

describe('the plan offer cards', () => {
  it('the same four hardware specs in the same order in every plan card, and full detail rows in Compare plans', async () => {
    await renderPage(page, {});
    await screen.findByRole('group', { name: 'Alpha' }, { timeout: 15_000 });
    const labels = (n: string) => specRows(n).map(([l]) => l);
    expect(labels('Alpha')).toEqual(labels('Beta'));
    expect(labels('Beta')).toEqual([strings['spec.cores'], strings['spec.ram'], strings['spec.disk'], strings['spec.net']]);
    // Network value says "up to" clearly under the Network label.
    expect(specRows('Beta').find(([l]) => l === strings['spec.net'])?.[1]).toMatch(/^up to 500 Mbps$/);
    // Detail rows live in Compare plans under the cards.
    const tableLabels = [...within(screen.getByRole('region', { name: strings['plans.cmp.title'] })).getByRole('table').querySelectorAll('tbody tr')].map(
      (tr) => tr.querySelector('th, td')?.textContent ?? '',
    );
    for (const k of ['buy.resSnapshots', 'buy.resNetwork', 'buy.resAliases', 'buy.resBotUrls', 'plans.email', 'plans.cmp.vms'] as const) {
      expect(tableLabels).toContain(strings[k]);
    }
    // Email leads its own heading, right under it.
    expect(tableLabels.indexOf(strings['plans.email'])).toBe(tableLabels.indexOf(strings['plans.cmp.group.email']) + 1);
    expect(tableLabels.indexOf(strings['plans.includedAi'])).toBe(tableLabels.indexOf(strings['plans.cmp.group.ai']) + 1);
    expect(tableLabels).not.toContain(strings['buy.resDiskIo']);
    // Paid plan shows live locations with room and leaves out full ones.
    const flags = await within(column('Beta')).findByRole('img', { name: /^Available in / });
    expect(flags.getAttribute('aria-label')).toContain('Frankfurt, Germany');
    expect(flags.getAttribute('aria-label')).toContain('Helsinki, Finland');
    expect(flags.getAttribute('aria-label')).toContain('Singapore');
    expect(flags.getAttribute('aria-label')).not.toContain('New York');
    // The plan cards hold no table; Compare plans below is the page's one table.
    expect(document.querySelector('[data-section="plans"]')?.querySelector('table, [role="table"]') ?? null).toBeNull();
    expect(screen.getAllByRole('table')).toEqual([within(screen.getByRole('region', { name: strings['plans.cmp.title'] })).getByRole('table')]);
  });

  it('the AI wording names no limit: only the tier and multiple', () => {
    for (const k of ['plans.includedAi', 'plans.aiTierMult', 'plans.aiMultStandard'] as const) {
      expect(strings[k]).not.toMatch(/token|request|credit|limit|\d/i);
    }
  });

  it('plans given out of order follow catalogue sort order, each with its own values', async () => {
    fx.plans = [plan('fam-b', 'Beta', 2, { ai_tier: 'pro' }, { cpu_cores: 8, ai_multiplier: 10 }), plan('fam-a', 'Alpha', 1, {}, { cpu_cores: 2, snapshots_per_computer: undefined })];
    await renderPage(page, {});
    await screen.findByRole('group', { name: 'Alpha' });
    expect(planCards().map((c) => c.getAttribute('aria-label'))).toEqual(['Alpha', 'Beta']);
    expect(specRows('Alpha').find(([l]) => l === strings['spec.cores'])?.[1]).toBe('2');
    expect(specRows('Beta').find(([l]) => l === strings['spec.cores'])?.[1]).toBe('8');
    expect(within(column('Beta')).getByText(strings['ai.included'])).toBeInTheDocument();
  });

  it('one card per plan with its price and one Choose button, no raw catalogue description', async () => {
    await renderPage(page, {});
    const beta = await screen.findByRole('group', { name: 'Beta' });
    expect(within(beta).getByText('$10.02')).toBeInTheDocument();
    expect(within(beta).getByText(strings['term.billed_one'])).toBeInTheDocument();
    expect(beta.textContent?.match(/\$10\.02/g)).toHaveLength(1);
    expect(screen.queryByText('Beta is for trying things out.')).toBeNull();
    // One Choose on the card, and the head of its column in Compare plans holds the same one: no third.
    expect(within(beta).getAllByRole('button', { name: 'Choose Beta' })).toHaveLength(1);
    expect(within(screen.getByRole('table')).getAllByRole('button', { name: 'Choose Beta' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Choose Beta' })).toHaveLength(2);
  });

  it('the Choose button opens the plan\'s checkout', async () => {
    const { router } = await renderPage(page, {});
    await screen.findByRole('group', { name: 'Beta' });
    await userEvent.click(within(column('Beta')).getByRole('button', { name: 'Choose Beta' }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'buy', plan: 'fam-b-v1' }));
  });
});

describe('highlight', () => {
  it('no hand-off: none says Suggested for you', async () => {
    await renderPage(page, {});
    await screen.findByRole('group', { name: 'Beta' });
    expect(screen.queryByText(strings.suggested)).toBeNull();
    expect(within(column('Beta')).getByRole('button', { name: 'Choose Beta' })).toBeEnabled();
    expect(within(column('Alpha')).getByRole('button', { name: 'Choose Alpha' })).toBeEnabled();
  });

  it('the hand-off plan says Suggested for you', async () => {
    await renderPage(page, { path: '/billing?plan=fam-a' });
    await screen.findByRole('group', { name: 'Alpha' });
    expect(within(column('Alpha')).getByText(strings.suggested, { exact: false })).toBeInTheDocument();
    expect(within(column('Beta')).queryByText(strings.suggested, { exact: false })).toBeNull();
  });

  it('the hand-off plan that also holds the person\'s servers shows both Suggested and the owned count in its header meta', async () => {
    fx.subs = [
      { id: 's1', state: 'active', plan_id: 'fam-a-v1', server_name: 'n1' },
      { id: 's2', state: 'active', plan_id: 'fam-a-v1', server_name: 'n2' },
      { id: 's3', state: 'active', plan_id: 'fam-b-v1', server_name: 'n3' },
    ];
    await renderPage(page, { path: '/billing?plan=fam-a' });
    await screen.findByRole('group', { name: 'Alpha' });
    expect(within(column('Alpha')).getByText(/Suggested for you/)).toBeInTheDocument();
    expect(within(column('Alpha')).getByText(/2 on this plan/)).toBeInTheDocument();
    expect(within(column('Beta')).getByText(/1 on this plan/)).toBeInTheDocument();
  });
});
