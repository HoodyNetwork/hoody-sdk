// Vitest: Skip the queue on the onboarding page. While the person waits in line for a free server (the `queue` headline)
// the two paid offers stand in the card (Offers.tsx; their own test: offers.test.tsx) and Compare paid plans under them,
// which shows in no other stage. It swaps the topics for the paid plans (cheapest first, marked as the lowest price) and
// Back to tour brings the topics back; each Choose <plan> opens Billing's own checkout for that plan version.
// Monthly | Yearly shows only when a plan sells a yearly term.
//
// The names are read through the module objects (L.skipShown, F.plansRule), so a missing one fails only the tests that need it.
import { act, fireEvent, renderPage, screen, waitFor, within } from '@app/testing';
import { answers, commerce, reply, setupFixtures, type FixtureRule } from '@core';
import type * as Kit from '@kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { links as billing } from '../billing/links';
import * as D from './data';
import * as F from './fixtures';
import * as L from './logic';
import type { Headline, Stage } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

type Str = Record<string, string>;
const S = strings as unknown as Str;
const find = (text: string | RegExp) => screen.findByText(text, undefined, { timeout: 10000 });
const choice = () => document.querySelector('[data-tour-choice]') as HTMLElement | null;
const panel = () => document.querySelector('[data-tour-panel]') as HTMLElement | null;
// The visible label, not the strings key: a missing key would give no name, and no name would match every button.
const skipButton = () => screen.queryByRole('button', { name: /^Compare paid plans/ });
const primaries = () => document.querySelectorAll('a[data-variant="primary"], button[data-variant="primary"]');
const plansRoute = commerce.commerceRoutes.plansRoute;
/** The catalogue as the API answers it, terms parsed as the page's read parses them (data.ts selectPlans). */
const parsed = () => D.selectPlans({ data: { plans: F.PLANS } });
const must = <T,>(el: T | null | undefined, what: string): T => {
  if (!el) throw new Error(`no ${what} yet`);
  return el;
};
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

describe('logic: when the choice shows, and what it says', () => {
  it('skipShown: only for the queue headline, and only while Billing is served', () => {
    expect(L.skipShown('queue', true)).toBe(true);
    expect(L.skipShown('queue', false)).toBe(false);
    for (const h of ['review', 'later', 'home', 'computers', null] as (Headline | null)[]) expect(L.skipShown(h, true), String(h)).toBe(false);
  });

  it('the stages behind the queue headline are the waits that ask nothing of the person', () => {
    const all = () => true;
    const shown = (s: Stage) => L.skipShown(L.headlineOf(s, all), true);
    for (const why of ['waiting', 'checkWaiting', 'checkPassed'] as const) expect(shown({ kind: 'blocked', why }), why).toBe(true);
    for (const why of ['review', 'checkReview', 'held', 'emailChange', 'invite', 'capacity', 'checkRequired', 'checkPhone', 'checkRefused', 'unclaimed', 'mailbox'] as const)
      expect(shown({ kind: 'blocked', why }), why).toBe(false);
    for (const s of [{ kind: 'loading' }, { kind: 'unread' }, { kind: 'looking' }, { kind: 'reserved' }, { kind: 'elsewhere' }, { kind: 'shared' }] as Stage[]) expect(shown(s), s.kind).toBe(false);
  });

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
    // Yearly only on sale: no Monthly | Yearly to pick between.
    const yearlyOnly = L.planOffers(D.selectPlans({ data: { plans: [plan({ id: 'y', family_id: 'fam-y', price_cents_per_month: 1000, billing_terms: [rawTerm(1000, 12, 2)] })] } }));
    expect(L.sellsYearly(yearlyOnly)).toBe(false);
    expect(L.planOffers(undefined)).toEqual([]);
  });

  it('the yearly switch only when a plan sells a yearly term; its badge only for one offer every plan gives', () => {
    const offers = L.planOffers(parsed());
    expect(L.sellsYearly(offers)).toBe(true);
    expect(L.yearlyFreeMonths(offers)).toBe(2);
    const monthly = L.planOffers(D.selectPlans({ data: { plans: F.PLANS.map((p) => ({ ...p, billing_terms: [p.billing_terms[0]] })) } }));
    expect(L.sellsYearly(monthly)).toBe(false);
    expect(L.yearlyFreeMonths(monthly)).toBeNull();
  });

  it('the cards rank by what they show a month on the term picked', () => {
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

describe('rendered: the choice beside the wait', () => {
  const plate = () => document.querySelector('[data-tour-plate]') as HTMLElement | null;
  /** One of the two offers in the arrival card, by its name. */
  const offer = (key: 'offer.shared' | 'offer.metal') => within(must(plate(), 'card')).queryByRole('group', { name: S[key]! });

  it('on the list for a free server: the offers and the choice sit in the arrival card, with the lowest real price', async () => {
    // A catalogue whose cheapest plan is not the default fixture's: the card follows the read, never a set figure.
    const mini = plan({ id: 'plan-mini-v1', family_id: 'fam-mini', price_cents_per_month: 750, text: { title: 'Mini' }, billing_terms: [rawTerm(750, 1)] });
    await renderPage(page, { state: 'waitingMixed', realm: 'all', rules: [F.plansRule([...F.PLANS, mini])] });
    await find(S['hero.waiting']!);
    await waitFor(() => {
      if (!offer('offer.shared')?.textContent?.includes('$7.50')) throw new Error('no priced offer yet');
    }, { timeout: 10000 });
    expect(within(must(choice(), 'choice')).getByRole('button', { name: S['plans.hero']! }).getAttribute('data-variant')).toBe('ghost');
    // The one accent is the shared plan's button, and it leads to the list of plans with none chosen.
    expect(primaries()).toHaveLength(1);
    expect(primaries()[0]?.textContent).toContain(S['offer.shared.go']);
    expect(primaries()[0]?.getAttribute('href')).toBe('#/billing?view=plans');
    expect(screen.getByText(S['plans.notice']!)).toBeTruthy();
  });

  it('waiting with questions still to answer: only one primary action on the screen', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all', rules: [reply(routes.answers, answers.ok({ data: { questions: [{ key: 'first_goal', version: 1, min_picks: 1, max_picks: 2, options: ['ai_agents', 'files'], exclusive: [] }], answers: [] } }))] });
    await waitFor(() => expect(skipButton()).toBeTruthy(), { timeout: 10000 });
    await waitFor(() => expect(document.querySelector('[data-load-ask]')).toBeTruthy(), { timeout: 10000 });
    expect(primaries()).toHaveLength(1);
  });

  // The plans read answered (counted at the fixture), then a tick for the page to draw it: the line is judged after the
  // answer, never while the read is still out (when it names no price either).
  const settledRead = async (answered: () => number) => {
    await waitFor(() => expect(answered()).toBeGreaterThan(0), { timeout: 10000 });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
  };

  it('the plans read failed: the choice and the offer stay, and the offer names no price', async () => {
    let n = 0;
    await renderPage(page, { state: 'waitingMixed', realm: 'all', rules: [reply(plansRoute, () => { n += 1; return answers.refused(500, 'SERVER_ERROR'); })] });
    await find(S['hero.waiting']!);
    await settledRead(() => n);
    const shared = must(offer('offer.shared'), 'shared offer');
    expect(shared.textContent).not.toContain('$');
    expect(within(shared).getByRole('link', { name: S['offer.shared.go'] }).getAttribute('href')).toContain('view=plans');
    expect(skipButton()).toBeTruthy();
  });

  it('no plan on sale: the shared offer says so and has no button; the accent stands on the bare metal', async () => {
    let n = 0;
    await renderPage(page, { state: 'waitingMixed', realm: 'all', rules: [reply(plansRoute, () => { n += 1; return answers.ok({ data: { plans: [] } }); })] });
    await find(S['hero.waiting']!);
    await settledRead(() => n);
    const shared = must(offer('offer.shared'), 'shared offer');
    await waitFor(() => expect(shared.textContent).toContain(S['plans.none']));
    expect(shared.textContent).not.toContain('$');
    expect(within(shared).queryByRole('link')).toBeNull();
    expect([...primaries()].map((a) => a.textContent)).toEqual([S['offer.metal.go']]);
    expect(skipButton()).toBeTruthy();
  });

  it('a session that may not buy plans, a framed page or a load without Billing sees no choice; bare metal stays where it may be rented', async () => {
    gate.billing = false;
    const z = await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await find(S['hero.waiting']!);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(choice()).toBeNull();
    expect(document.querySelector('[data-offers]')).toBeNull();
    z.unmount();
    gate.billing = true;
    gate.purchase = false;
    const a = await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await find(S['hero.waiting']!);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(choice()).toBeNull();
    expect(offer('offer.shared')).toBeNull();
    expect(offer('offer.metal')).toBeTruthy();
    a.unmount();
    gate.purchase = true;
    gate.framed = true;
    const b = await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await find(S['hero.waiting']!);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(choice()).toBeNull();
    expect(document.querySelector('[data-offers]')).toBeNull();
    b.unmount();
    // The same wait, buying allowed and unframed: the choice is there (so the two above are not a page that never shows it).
    gate.framed = false;
    await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await waitFor(() => expect(skipButton()).toBeTruthy(), { timeout: 10000 });
  });

  const noChoice: Array<[string, { state: string; realm?: string; rules?: FixtureRule[] }, string]> = [
    ['ready', { state: 'ready' }, 'now.ready'],
    ['making', { state: 'making' }, 'now.making'],
    ['reserved', { state: 'reserved', realm: 'all' }, 'now.reserved'],
    ['needs an invite (home)', { state: 'invite', realm: 'all' }, 'offer.body'],
    ['servers full (home)', { state: 'capacity', realm: 'all' }, 'now.blocked.capacity'],
    ['check required (home)', { state: 'checkRequired', realm: 'all' }, 'now.blocked.checkRequired'],
    ['under review', { state: 'invite', realm: 'all', rules: setupFixtures('review') }, 'now.blocked.review'],
    ['on hold (later)', { state: 'invite', realm: 'all', rules: setupFixtures('held') }, 'now.blocked.held'],
    ['a failed read', { state: 'error' }, 'hero.unread'],
  ];
  for (const [label, opts, status] of noChoice)
    it(`no choice when ${label}`, async () => {
      await renderPage(page, opts);
      await find(S[status]!.replace('{{name}}', 'atlas'));
      // Give a plans read the time to answer: the choice must not appear late either.
      await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
      expect(choice()).toBeNull();
      expect(skipButton()).toBeNull();
    });

  it('while the first read is out: no choice', async () => {
    await renderPage(page, { state: 'loading' });
    await find(S['hero.loading']!);
    expect(choice()).toBeNull();
  });
});

describe('rendered: the paid plans in the topics\' place', () => {
  let shown: Awaited<ReturnType<typeof renderPage>> | null = null;
  const open = async (rules: FixtureRule[] = []) => {
    shown = await renderPage(page, { state: 'waitingMixed', realm: 'all', rules });
    await find(S['hero.waiting']!);
    const button = await waitFor(() => {
      const b = skipButton();
      if (!b) throw new Error('no choice yet');
      return b;
    }, { timeout: 10000 });
    fireEvent.click(button);
    return waitFor(() => {
      const p = panel();
      if (!p || within(p).queryAllByRole('link', { name: /^Choose / }).length === 0) throw new Error('no plans yet');
      return p;
    }, { timeout: 10000 });
  };

  it('Compare paid plans swaps the topics for the plans, cheapest first; Back to tour brings the topics and the choice back', async () => {
    const p = await open();
    expect(screen.queryByRole('button', { name: S['tour.more'] })).toBeNull();
    expect(choice()).toBeNull();
    expect(p.textContent).toContain(S['plans.notice']);
    const names = within(p).getAllByRole('link', { name: /^Choose / }).map((a) => a.textContent?.trim());
    expect(names).toEqual(['Choose Plus', 'Choose Pro']);
    // The cheapest is marked as the lowest price, and its Choose is the one accent.
    const cards = [...p.querySelectorAll('[data-kit="plan-grid"] > *')] as HTMLElement[];
    expect(cards[0]?.textContent).toContain(S['plans.lowest']);
    expect(cards[1]?.textContent).not.toContain(S['plans.lowest']);
    expect(primaries()).toHaveLength(1);
    expect(primaries()[0]?.textContent).toContain('Choose Plus');
    // The arrival card stays above the plans panel in reading order.
    const plate = document.querySelector('[data-tour-plate]') as HTMLElement;
    expect(plate).toBeTruthy();
    expect(plate.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The focus moved to the way back (the button pressed is gone).
    const back = within(p).getByRole('button', { name: S['plans.back'] });
    expect(document.activeElement).toBe(back);
    fireEvent.click(back);
    await waitFor(() => expect(screen.getByRole('button', { name: S['tour.more'] })).toBeTruthy());
    expect(panel()).toBeNull();
    expect(choice()).toBeTruthy();
    expect(screen.getByText(S['hero.waiting']!)).toBeTruthy();
    expect(document.activeElement).toBe(skipButton());
  });

  it('Choose <plan> opens Billing\'s own checkout for that plan version, coming back here when closed', async () => {
    const p = await open();
    const href = (name: string) => within(p).getByRole('link', { name }).getAttribute('href') ?? '';
    expect(href('Choose Plus')).toContain(billing.checkout('buy', { plan: 'plan-plus-v2', exact: true, from: '/onboarding' }));
    expect(href('Choose Pro')).toContain(billing.checkout('buy', { plan: 'plan-pro-v2', exact: true, from: '/onboarding' }));
    expect(href('Choose Plus')).toMatch(/[?&]checkout=buy(&|$)/);
    expect(within(p).getByRole('link', { name: S['plans.compare'] }).getAttribute('href')).toContain(billing.plans.split('#')[0]);
  });

  it('with a discount code: each card at the reduced price with the normal one struck, monthly and yearly, and Choose names the plan too', async () => {
    const reduced = (F.PLANS as Record<string, unknown>[]).map((p) => {
      const list = p.price_cents_per_month as number;
      const terms = p.billing_terms as Record<string, number>[];
      const less = (n: number) => Math.floor((n * 70) / 100);
      return {
        ...p,
        price_cents_per_month: less(list),
        billing_terms: terms.map((x) => ({ ...x, list_cents: less(list) * x.term_months!, charge_cents: less(x.charge_cents!), savings_cents: less(list) * x.term_months! - less(x.charge_cents!), effective_cents_per_month: Math.floor(less(x.charge_cents!) / x.term_months!) })),
        sale: { percent_off: 30, list_price_cents_per_month: list, list_billing_terms: terms, code: 'YE30-7KQ4-M9XR' },
      };
    });
    const p = await open([reply(plansRoute, () => answers.ok({ data: { plans: reduced } }))]);
    const cards = [...p.querySelectorAll('[data-kit="plan-grid"] > *')] as HTMLElement[];
    expect(cards.map((c) => c.querySelector('s')?.textContent)).toEqual(['$10.00', '$25.00']);
    expect(cards[0]!.textContent).toContain('$7.00');
    expect(cards[1]!.textContent).toContain('$17.50');
    const href = () => within(p).getByRole('link', { name: 'Choose Plus' }).getAttribute('href') ?? '';
    const plus = reduced.find((x) => (x as { id?: unknown }).id === 'plan-plus-v2') as unknown as { family_id: string };
    expect(new URLSearchParams(href().split('?')[1]).get('family')).toBe(plus.family_id);
    expect(href()).toContain('sale=true');
    fireEvent.click(within(within(p).getByRole('radiogroup', { name: S['plans.term'] })).getByRole('radio', { name: S['plans.yearly'] }));
    await waitFor(() => expect(href()).toContain('term=12'));
    // Still the normal monthly price struck, never the reduced monthly one.
    expect([...p.querySelectorAll('[data-plan-part="price-was"] s')].map((x) => x.textContent)).toEqual(['$10.00', '$25.00']);
  });

  it('Monthly | Yearly: the real terms\' prices, and Choose opens the yearly checkout', async () => {
    const p = await open();
    expect(within(p).getAllByText('$10').length).toBeGreaterThan(0);
    const term = within(p).getByRole('radiogroup', { name: S['plans.term'] });
    fireEvent.click(within(term).getByRole('radio', { name: S['plans.yearly'] }));
    await waitFor(() => expect(within(p).getByRole('link', { name: 'Choose Plus' }).getAttribute('href')).toContain(billing.checkout('buy', { plan: 'plan-plus-v2', exact: true, term: 12, from: '/onboarding' })));
    // One precision for the row: yearly figures carry cents ($8.33, $20.83), so every card keeps them.
    expect(within(p).getAllByText('$8.33').length).toBeGreaterThan(0);
    expect(within(p).getAllByText('$20.83').length).toBeGreaterThan(0);
    expect(p.textContent).toContain(S['plans.billedYearly']!.replace('{{total}}', '$100.00'));
  });

  it('no plan sells a yearly term: no Monthly | Yearly switch', async () => {
    await renderPage(page, { state: 'waitingMixed', realm: 'all', rules: [F.plansRule(F.PLANS.map((x) => ({ ...x, billing_terms: [x.billing_terms[0]] })))] });
    await find(S['hero.waiting']!);
    fireEvent.click(await waitFor(() => must(skipButton(), 'choice'), { timeout: 10000 }));
    const p = await waitFor(() => must(panel(), 'panel'), { timeout: 10000 });
    await waitFor(() => expect(within(p).getByRole('link', { name: 'Choose Plus' })).toBeTruthy());
    expect(within(p).queryByRole('radiogroup', { name: S['plans.term'] })).toBeNull();
  });

  it('the plans read failed: the plans say so with Try again, and the way back stays', async () => {
    await renderPage(page, { state: 'waitingMixed', realm: 'all', rules: [reply(plansRoute, answers.refused(500, 'SERVER_ERROR'))] });
    await find(S['hero.waiting']!);
    fireEvent.click(await waitFor(() => must(skipButton(), 'choice'), { timeout: 10000 }));
    const p = await waitFor(() => must(panel(), 'panel'), { timeout: 10000 });
    await waitFor(() => expect(within(p).getByText(S['plans.loadErr']!)).toBeTruthy(), { timeout: 10000 });
    expect(within(p).queryByRole('link', { name: /^Choose / })).toBeNull();
    expect(within(p).getByRole('button', { name: S['plans.back'] })).toBeTruthy();
  });

  it('Back to tour comes back to the topic page the person had picked', async () => {
    await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await find(S['hero.waiting']!);
    fireEvent.click(await screen.findByRole('button', { name: S['tour.more'] }, { timeout: 10000 }));
    expect(screen.getByRole('button', { name: S['tour.previous'] })).toBeTruthy();
    fireEvent.click(must(skipButton(), 'choice'));
    const p = await waitFor(() => must(panel(), 'panel'), { timeout: 10000 });
    fireEvent.click(within(p).getByRole('button', { name: 'Back to tour' }));
    expect(await screen.findByRole('button', { name: S['tour.previous'] }, { timeout: 10000 })).toBeTruthy();
  });

  it('Yearly ranks by the yearly figures: the cheaper a month on that term comes first, marked and accented', async () => {
    const p = await open([F.plansRule(reversing())]);
    const cardsOf = () => [...p.querySelectorAll('[data-kit="plan-grid"] > *')] as HTMLElement[];
    expect(cardsOf()[0]?.textContent).toContain('Small');
    fireEvent.click(within(within(p).getByRole('radiogroup', { name: 'Billing term' })).getByRole('radio', { name: /Yearly/ }));
    await waitFor(() => expect(cardsOf()[0]?.textContent).toContain('Medium'));
    expect(cardsOf()[0]?.textContent).toContain('Lowest price');
    expect(cardsOf()[1]?.textContent).not.toContain('Lowest price');
    expect(primaries()).toHaveLength(1);
    expect(primaries()[0]?.textContent).toContain('Choose Medium');
  });

  it('a read again that fails shows the failure, never the earlier prices to buy at', async () => {
    let n = 0;
    const p = await open([reply(plansRoute, () => (n++ === 0 ? answers.ok({ data: { plans: F.PLANS } }) : answers.refused(500, 'SERVER_ERROR')))]);
    expect(within(p).getAllByRole('link', { name: /^Choose / })).toHaveLength(2);
    await act(async () => { await shown!.queryClient.invalidateQueries(); });
    await waitFor(() => expect(within(must(panel(), 'panel')).getByText('The plans could not be loaded.')).toBeTruthy(), { timeout: 10000 });
    expect(within(must(panel(), 'panel')).queryByRole('link', { name: /^Choose / })).toBeNull();
    // Nor a term switch (or its offer) from the earlier read.
    expect(within(must(panel(), 'panel')).queryByRole('radiogroup')).toBeNull();
    expect(choice()).toBeNull();
  });

  it('yearly only on sale: each card says so and its Choose opens the yearly checkout; the offer says what a year costs', async () => {
    let n = 0;
    const yearly = [
      plan({ id: 'plan-plus-v2', family_id: 'fam-plus', price_cents_per_month: 1200, text: { title: 'Small' }, billing_terms: [rawTerm(1200, 12, 2)] }),
      plan({ id: 'plan-pro-v2', family_id: 'fam-pro', price_cents_per_month: 2900, text: { title: 'Medium' }, billing_terms: [rawTerm(2900, 12, 2)] }),
    ];
    await renderPage(page, { state: 'waitingMixed', realm: 'all', rules: [reply(plansRoute, () => { n += 1; return answers.ok({ data: { plans: yearly } }); })] });
    await find(S['hero.waiting']!);
    await waitFor(() => expect(n).toBeGreaterThan(0), { timeout: 10000 });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    const plateEl = document.querySelector('[data-tour-plate]') as HTMLElement;
    // Twelve months with two free at $12: $10 a month, and the $120.00 that is really paid.
    expect(plateEl.textContent).toContain('$10');
    expect(plateEl.textContent).toContain(S['plans.billedYearly']!.replace('{{total}}', '$120.00'));
    fireEvent.click(must(skipButton(), 'choice'));
    const p = await waitFor(() => {
      const el = panel();
      if (!el || !within(el).queryByRole('link', { name: 'Choose Small' })) throw new Error('no plans yet');
      return el;
    }, { timeout: 10000 });
    expect(within(p).queryByRole('radiogroup')).toBeNull();
    expect(within(p).getAllByText('Yearly only')).toHaveLength(2);
    expect(p.textContent).toContain('$120.00 billed yearly');
    expect(within(p).getByRole('link', { name: 'Choose Small' }).getAttribute('href')).toContain(billing.checkout('buy', { plan: 'plan-plus-v2', exact: true, term: 12, from: '/onboarding' }));
  });
});
