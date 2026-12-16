// The Hardware row's explanation is the card's own. A paid plan's machine is shared only with other paid-plan servers,
// never with free ones (plans.sharedTipPaid); that is never true of Free, so the Free card keeps its own words
// (plans.sharedTip). Which card is Free is structural: the one card drawn without a catalogue plan (a catalogue plan
// priced 0 is no plan on sale), never a name match.
import { renderPage, screen, userEvent, within } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const fx = vi.hoisted(() => ({ plans: [] as unknown[] }));
vi.mock('./data', async (orig) => {
  const o = await orig<Record<string, unknown>>();
  return { ...o, usePlans: () => ({ data: fx.plans, isPending: false, isError: false, refetch: () => undefined }) };
});

const res = { cpu_cores: 2, ram_gb: 4, disk_limit_gb: 60, disk_io_read_mib: 400, disk_io_write_mib: 400, network_limit_mbps: 500, max_computers: 3, snapshots_per_computer: 3, ai_multiplier: 4 };
const plan = (id: string, title: string, sort: number) => ({
  id: `${id}-v1`, family_id: id, price_cents_per_month: 1000 + sort, hold_days: 7, ai_tier: 'plus', sort_order: sort, max_proxy_aliases: 6, max_bot_urls: 3,
  text: { title, type_label: 'Shared server', description: `${title} is for trying things out.` },
  resources: res,
});
// A plan named "Free" in the catalogue is still a paid plan: the words follow what the card is, not its name.
beforeEach(() => {
  fx.plans = [plan('fam-a', 'Alpha', 1), plan('fam-f', 'Free', 2)];
});

const T = strings as Record<string, string>;
const cards = () => [...document.querySelectorAll<HTMLElement>('[data-section="plans"] [data-plan-id]')];

describe('the Hardware tip says who shares the machine, per card', () => {
  it('paid catalogue plans (even one titled "Free") show paid-only sharing tip in Compare; the Free strip never says it', async () => {
    await renderPage(page, {});
    await screen.findByRole('group', { name: 'Alpha' }, { timeout: 15_000 });
    expect(cards().map((c) => c.getAttribute('aria-label'))).toEqual(['Alpha', 'Free']);
    const cmp = await screen.findByRole('region', { name: T['plans.cmp.title']! });
    const sharedBtns = within(cmp).getAllByRole('button', { name: T['plans.cmp.shared']! });
    expect(sharedBtns).toHaveLength(2);
    for (const btn of sharedBtns) {
      await userEvent.setup().click(btn);
      expect(await screen.findByText(T['plans.sharedTipPaid']!)).toBeVisible();
      await userEvent.setup().keyboard('{Escape}');
    }
    const plansSec = document.querySelector<HTMLElement>('[data-section="plans"]')!;
    expect(plansSec.textContent).not.toContain(T['plans.sharedTipPaid']!);
  });

  it('the words: the paid tip claims paid-only sharing and better quality; the Free tip claims neither', () => {
    const paid = T['plans.sharedTipPaid']!;
    const free = T['plans.sharedTip']!;
    expect(paid).toMatch(/only with other paid-plan servers, never with free ones/);
    expect(paid).toMatch(/quality and performance are far higher than on Free/);
    // The isolation sentence both tips keep.
    for (const s of [paid, free]) expect(s).toMatch(/the machine is shared, your computers are not/i);
    expect(free).not.toMatch(/paid|performance|quality/i);
    // An InfoTip takes at most 200 characters in English; no internal words.
    for (const s of [paid, free]) {
      expect(s.length).toBeLessThanOrEqual(200);
      expect(s).not.toMatch(/paid-host|free-host|tenant pool|pool/i);
    }
  });
});
