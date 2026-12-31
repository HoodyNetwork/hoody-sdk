// Vitest: the paid servers beside the wait on the onboarding page. A person on the list for a free server sees them in the arrival
// card under "Don't want to wait?", with the word that this is optional and the place is kept (Offers.tsx; the cards' own test:
// offers.test.tsx). Also the plan figures the page reads (logic.ts, data.ts selectPlans).
import { act, renderPage, screen, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import type * as Kit from '@kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as D from './data';
import * as F from './fixtures';
import { OFFER } from './fixtures.links';
import * as L from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 10000 };
const find = (text: string | RegExp) => screen.findByText(text, undefined, WAIT);
const primaries = () => document.querySelectorAll('a[data-variant="primary"], button[data-variant="primary"]');
/** The catalogue as the API answers it, terms parsed as the page's read parses them (data.ts selectPlans). */
const parsed = () => D.selectPlans({ data: { plans: F.PLANS } });
const plan = (over: Record<string, unknown>) => ({ ...(F.PLANS[0] as Record<string, unknown>), ...over });

// The purchase permission and the frame, as Home's waiting test drives them.
const gate = vi.hoisted(() => ({ purchase: true, framed: false, billing: true }));
vi.mock('@kit', async (orig) => {
  const kit = await orig<typeof Kit>();
  const usePageLink: typeof kit.usePageLink = (id) => (id === 'billing' && !gate.billing ? null : kit.usePageLink(id));
  return { ...kit, usePageLink };
});
vi.mock('@core', async (orig) => {
  const core = await orig<Record<string, unknown>>();
  const can = core.useCan as (cap: string) => boolean;
  return { ...core, useCan: (cap: string) => (cap === 'financial.subscriptions.purchase' ? gate.purchase : can(cap)), isFramed: () => gate.framed };
});

/** A billing term as the API lists it (fixtures.ts's own shape). */
const rawTerm = (price: number, months: number, free = 0, pct = 0) => {
  const list = price * months;
  const charge = Math.round(price * (months - free) * (1 - pct / 100));
  return { term_months: months, billed_months: months - free, free_months: free, discount_percent: pct, list_cents: list, charge_cents: charge, savings_cents: list - charge, effective_cents_per_month: Math.floor(charge / months) };
};
/** Small and Medium where a yearly discount makes Medium the cheaper a month: $12 vs $14 monthly, $11 vs $7 yearly. */
const reversing = () => [
  plan({ id: 'plan-plus-v2', family_id: 'fam-plus', price_cents_per_month: 1200, text: { title: 'Small' }, billing_terms: [rawTerm(1200, 1), rawTerm(1200, 12, 1)] }),
  plan({ id: 'plan-pro-v2', family_id: 'fam-pro', price_cents_per_month: 1400, text: { title: 'Medium' }, billing_terms: [rawTerm(1400, 1), rawTerm(1400, 12, 0, 50)] }),
];

afterEach(() => {
  gate.purchase = true;
  gate.framed = false;
  gate.billing = true;
  F.resetFixtureServer();
});

describe('logic: the plans on sale', () => {
  it('planOffers: the plans on sale, cheapest first, each named once; the free plan and malformed rows never show', () => {
    const offers = L.planOffers(parsed());
    expect(offers.map((o) => [o.title, o.monthlyCents])).toEqual([['Plus', 1000], ['Pro', 2500]]);
    expect(offers[0]?.facts).toEqual({ computers: 12, cores: 3, ram: 6, disk: 75 });
    expect(offers[0]?.yearly?.effectiveCentsPerMonth).toBe(833);
    // Free (price 0), a row without a family, the same id twice, and an id that is another row's family are not offered.
    const odd = L.planOffers([
      ...parsed(),
      plan({ id: 'free', family_id: 'fam-free', price_cents_per_month: 0 }),
      plan({ id: 'nofam', family_id: undefined }),
      plan({ id: 'twice', family_id: 'fam-a' }),
      plan({ id: 'twice', family_id: 'fam-b' }),
      plan({ id: 'fam-plus', family_id: 'fam-x', price_cents_per_month: 100 }),
    ]);
    expect(odd.map((o) => o.id)).toEqual(['plan-plus-v2', 'plan-pro-v2']);
    // A plan sold only on a longer term stays (its card shows that term) but counts as no monthly plan; one the
    // read lists no terms for (an older catalogue) is monthly at its list price.
    const terms = L.planOffers(D.selectPlans({ data: { plans: [
      plan({ id: 'q', family_id: 'fam-q', price_cents_per_month: 500, billing_terms: [rawTerm(500, 3)] }),
      plan({ id: 'old', family_id: 'fam-old', price_cents_per_month: 900, billing_terms: undefined }),
      plan({ id: 'mq', family_id: 'fam-mq', price_cents_per_month: 1000, billing_terms: [rawTerm(1000, 1), rawTerm(1000, 3)] }),
      plan({ id: 'm', family_id: 'fam-m', price_cents_per_month: 1100, billing_terms: [rawTerm(1100, 1)] }),
    ] } }));
    expect(terms.map((o) => [o.id, o.monthlyCents])).toEqual([['q', null], ['old', 900], ['mq', 1000], ['m', 1100]]);
    const [q, old, mq] = terms;
    expect(L.shownTerm(q!, 1)).toMatchObject({ months: 3, perMonth: 500, fallback: true, only: true });
    expect(L.shownTerm(old!, 12)).toMatchObject({ months: 1, perMonth: 900, fallback: true, only: true });
    expect(L.shownTerm(mq!, 12)).toMatchObject({ months: 1, fallback: true, only: false });
    expect(L.planOffers(undefined)).toEqual([]);
  });

  it('the plans rank by what they show a month on the term picked', () => {
    const offers = L.planOffers(D.selectPlans({ data: { plans: reversing() } }));
    expect(L.rankOffers(offers, 1).map((o) => o.title)).toEqual(['Small', 'Medium']);
    expect(L.rankOffers(offers, 12).map((o) => o.title)).toEqual(['Medium', 'Small']);
    expect(L.shownMonthly(offers[1]!, 12)).toBe(700);
  });

  it('priceText: whole dollars drop the cents; an amount with cents keeps them', () => {
    expect(L.priceText(1200)).toBe('$12');
    expect(L.priceText(2416)).toBe('$24.16');
    expect(L.priceText(1200, true)).toBe('$12.00');
  });

  it('the plans read: an answer without its list is a failed read, never "nothing on sale"', () => {
    expect(() => D.selectPlans({ data: {} })).toThrow();
    expect(() => D.selectPlans(null)).toThrow();
    expect(D.selectPlans({ data: { plans: [] } })).toEqual([]);
  });
});

describe('rendered: the paid servers beside the wait', () => {
  const plate = () => within(document.querySelector('[data-tour-plate]') as HTMLElement);
  const offers = () => document.querySelector('[data-offers]');
  const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 50)); });

  it('on the list for a free server: "Don\'t want to wait?", that it is optional and the place is kept, then the servers; no accent but the star and no second chooser', async () => {
    await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await find(strings['hero.waiting']);
    const plus = await plate().findByRole('button', { name: OFFER.plus }, WAIT);
    const order = [plate().getByRole('heading', { name: strings['skip.action'] }), plate().getByText(strings['skip.note']), plus];
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(strings['skip.note']).toMatch(/optional/);
    expect(plate().getByRole('button', { name: OFFER.pro })).toBeTruthy();
    expect(plate().getByRole('button', { name: OFFER.metal })).toBeTruthy();
    // The star button alone is highlighted.
    await waitFor(() => expect([...primaries()].map((e) => !!e.closest('[data-star-button]'))).toEqual([true]), WAIT);
    expect(document.querySelectorAll('[data-offers]')).toHaveLength(1);
    expect(screen.getByRole('button', { name: strings['tour.more'] })).toBeTruthy();
  });

  it('waiting with questions still to answer: at most one primary action on the screen', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all', rules: [reply(routes.answers, answers.ok({ data: { questions: [{ key: 'first_goal', version: 1, min_picks: 1, max_picks: 2, options: ['ai_agents', 'files'], exclusive: [] }], answers: [] } }))] });
    await plate().findByRole('button', { name: OFFER.plus }, WAIT);
    await waitFor(() => expect(document.querySelector('[data-load-ask]')).toBeTruthy(), WAIT);
    expect(primaries().length).toBeLessThanOrEqual(1);
  });

  // The cards read the plans through Billing, whose samples are its own: the answer is set on that read.
  it.each([
    ['failed, over an earlier answer too', { status: 'error', error: new Error('no answer'), fetchStatus: 'idle' }],
    ['says that no plan is on sale', { status: 'success', data: [], fetchStatus: 'idle' }],
  ] as const)('the plans read %s: the whole machines stay, and no shared server is named or priced', async (_, answer) => {
    const { queryClient } = await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await plate().findByRole('button', { name: OFFER.plus }, WAIT);
    await act(async () => {
      const reads = queryClient.getQueryCache().getAll().filter((q) => JSON.stringify(q.queryKey).includes('"billing","plans"'));
      expect(reads.length).toBeGreaterThan(0);
      for (const q of reads) q.setState(answer);
    });
    await waitFor(() => expect(plate().queryByRole('button', { name: OFFER.plus })).toBeNull());
    expect(plate().queryByRole('button', { name: OFFER.pro })).toBeNull();
    expect(plate().getByRole('button', { name: OFFER.metal })).toBeTruthy();
  });

  it('a suspended account: the servers stay, every button is off', async () => {
    const { queryClient } = await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await plate().findByRole('button', { name: OFFER.plus }, WAIT);
    const off = (name: string | RegExp) => {
      const b = plate().getByRole('button', { name }) as HTMLButtonElement;
      return b.disabled || b.getAttribute('aria-disabled') === 'true';
    };
    const names = [OFFER.plus, OFFER.pro, OFFER.metal];
    expect(names.map(off)).toEqual([false, false, false]);
    // The account's own read (Billing's, shared with its Servers page) says so.
    await act(async () => {
      const reads = queryClient.getQueryCache().getAll().filter((q) => JSON.stringify(q.queryKey).includes('servers.account'));
      expect(reads.length).toBeGreaterThan(0);
      for (const q of reads) q.setState({ data: { banned: true }, status: 'success', fetchStatus: 'idle' });
    });
    await waitFor(() => expect(names.map(off)).toEqual([true, true, true]));
  });

  it('a session that may not buy plans sees the whole machines alone; a framed page or a load without Billing sees no servers', async () => {
    gate.billing = false;
    const z = await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await find(strings['hero.waiting']);
    await tick();
    expect(offers()).toBeNull();
    z.unmount();
    gate.billing = true;
    gate.purchase = false;
    const a = await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    expect(await plate().findByRole('button', { name: OFFER.metal }, WAIT)).toBeTruthy();
    expect(plate().queryByRole('button', { name: OFFER.plus })).toBeNull();
    a.unmount();
    gate.purchase = true;
    gate.framed = true;
    await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await find(strings['hero.waiting']);
    await tick();
    expect(offers()).toBeNull();
  });
});
