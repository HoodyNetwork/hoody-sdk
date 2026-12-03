// Vitest: Skip the queue on the onboarding page. While the person waits in line for a free server (the `queue` headline)
// a choice under the large line offers a paid server now; it shows in no other stage. Its line names the lowest monthly
// price of the real plans read, and no price when that read fails. Skip the queue swaps the topics for the paid plans
// (cheapest first, marked as the lowest price) and Back to tour brings the topics back; each Choose <plan> opens Billing's
// own checkout for that plan version. Monthly | Yearly shows only when a plan sells a yearly term.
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
const skipButton = () => screen.queryByRole('button', { name: 'Skip the queue' });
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
    expect(offers.map((o) => [o.title, o.monthlyCents])).toEqual([['Small', 1200], ['Medium', 2900], ['Large', 5900]]);
    expect(offers[0]?.facts).toEqual({ computers: 3, cores: 2, ram: 4, disk: 60 });
    expect(offers[0]?.yearly?.effectiveCentsPerMonth).toBe(1000);
    expect(L.lowestMonthly(offers)).toBe(1200);
    // Free (price 0), a row without a family, the same id twice, and an id that is another row's family are not offered.
    const odd = L.planOffers([
      ...parsed(),
      plan({ id: 'free', family_id: 'fam-free', price_cents_per_month: 0 }),
      plan({ id: 'nofam', family_id: undefined }),
      plan({ id: 'twice', family_id: 'fam-a' }),
      plan({ id: 'twice', family_id: 'fam-b' }),
      plan({ id: 'fam-plus', family_id: 'fam-x', price_cents_per_month: 100 }),
    ]);
    expect(odd.map((o) => o.id)).toEqual(['plan-plus-v2', 'plan-pro-v2', 'plan-max-v1']);
    // A plan sold only on a longer term stays (its card shows that term) but never sets the line's "a month" price; one the
    // read lists no terms for (an older catalogue) is monthly at its list price.
    const terms = L.planOffers(D.selectPlans({ data: { plans: [
      plan({ id: 'q', family_id: 'fam-q', price_cents_per_month: 500, billing_terms: [rawTerm(500, 3)] }),
      plan({ id: 'old', family_id: 'fam-old', price_cents_per_month: 900, billing_terms: undefined }),
      plan({ id: 'mq', family_id: 'fam-mq', price_cents_per_month: 1000, billing_terms: [rawTerm(1000, 1), rawTerm(1000, 3)] }),
      plan({ id: 'm', family_id: 'fam-m', price_cents_per_month: 1100, billing_terms: [rawTerm(1100, 1)] }),
    ] } }));
    expect(terms.map((o) => [o.id, o.monthlyCents])).toEqual([['q', null], ['old', 900], ['mq', 1000], ['m', 1100]]);
    expect(L.lowestMonthly(terms)).toBe(900);
    const [q, old, mq] = terms;
    expect(L.shownTerm(q!, 1)).toMatchObject({ months: 3, perMonth: 500, fallback: true, only: true });
    expect(L.shownTerm(old!, 12)).toMatchObject({ months: 1, perMonth: 900, fallback: true, only: true });
    expect(L.shownTerm(mq!, 12)).toMatchObject({ months: 1, fallback: true, only: false });
    // Yearly only on sale: no Monthly | Yearly to pick between, and no "a month" price for the line.
    const yearlyOnly = L.planOffers(D.selectPlans({ data: { plans: [plan({ id: 'y', family_id: 'fam-y', price_cents_per_month: 1000, billing_terms: [rawTerm(1000, 12, 2)] })] } }));
    expect(L.sellsYearly(yearlyOnly)).toBe(false);
    expect(L.lowestMonthly(yearlyOnly)).toBeNull();
    expect(L.planOffers(undefined)).toEqual([]);
    expect(L.lowestMonthly([])).toBeNull();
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
  it('on the list for a free server: the choice sits under the large line, before the card, with the lowest real price', async () => {
    // A catalogue whose cheapest plan is not the default fixture's: the line follows the read, never a set figure.
    const mini = plan({ id: 'plan-mini-v1', family_id: 'fam-mini', price_cents_per_month: 750, text: { title: 'Mini' }, billing_terms: [rawTerm(750, 1)] });
    await renderPage(page, { state: 'waitingMixed', realm: 'all', rules: [F.plansRule([...F.PLANS, mini])] });
    await find(S['hero.queue']!);
    const strip = await waitFor(() => {
      const el = choice();
      if (!el?.textContent?.includes('$7.50')) throw new Error('no priced choice yet');
      return el;
    }, { timeout: 10000 });
    expect(within(strip).getByRole('heading', { name: 'Start a paid server right away' })).toBeTruthy();
    expect(strip.textContent).toContain('Paid plans start at $7.50 a month. Waiting stays free, and you keep your place.');
    // Under the large line and before the Getting started card in reading order (a phone shows it right after the line).
    const hero = screen.getByText(S['hero.queue']!);
    const plate = document.querySelector('[data-tour-plate]') as HTMLElement;
    expect(hero.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(strip.compareDocumentPosition(plate) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Skip the queue is the screen's one accent: the questions' Next and the topics are not.
    const button = within(strip).getByRole('button', { name: S['skip.action'] });
    expect(button.getAttribute('data-variant')).toBe('primary');
    expect(primaries()).toHaveLength(1);
  });

  it('waiting with questions still to answer: Skip the queue stays the one accent, the questions\' Next is secondary', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all', rules: [reply(routes.answers, answers.ok({ data: { questions: [{ key: 'first_goal', version: 1, min_picks: 1, max_picks: 2, options: ['ai_agents', 'files'], exclusive: [] }], answers: [] } }))] });
    await waitFor(() => expect(skipButton()).toBeTruthy(), { timeout: 10000 });
    await waitFor(() => expect(document.querySelector('[data-load-ask]')).toBeTruthy(), { timeout: 10000 });
    expect(primaries()).toHaveLength(1);
    expect(primaries()[0]?.textContent).toContain(S['skip.action']);
  });

  // The plans read answered (counted at the fixture), then a tick for the page to draw it: the line is judged after the
  // answer, never while the read is still out (when it names no price either).
  const settledRead = async (answered: () => number) => {
    await waitFor(() => expect(answered()).toBeGreaterThan(0), { timeout: 10000 });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
  };

  it('the plans read failed: the choice and its button stay, and the line names no price', async () => {
    let n = 0;
    await renderPage(page, { state: 'waitingMixed', realm: 'all', rules: [reply(plansRoute, () => { n += 1; return answers.refused(500, 'SERVER_ERROR'); })] });
    await find(S['hero.queue']!);
    await settledRead(() => n);
    expect(choice()?.textContent).toContain('Waiting stays free, and you keep your place.');
    expect(choice()?.textContent).not.toContain('$');
    expect(skipButton()).toBeTruthy();
  });

  it('no plan on sale: the line names no price', async () => {
    let n = 0;
    await renderPage(page, { state: 'waitingMixed', realm: 'all', rules: [reply(plansRoute, () => { n += 1; return answers.ok({ data: { plans: [] } }); })] });
    await find(S['hero.queue']!);
    await settledRead(() => n);
    expect(choice()?.textContent).toContain('Waiting stays free, and you keep your place.');
    expect(choice()?.textContent).not.toContain('$');
  });

  it('a session that may not buy, a framed page or a load without Billing sees no choice (as Home\'s waiting panel)', async () => {
    gate.billing = false;
    const z = await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await find(S['hero.queue']!);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(choice()).toBeNull();
    z.unmount();
    gate.billing = true;
    gate.purchase = false;
    const a = await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await find(S['hero.queue']!);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(choice()).toBeNull();
    a.unmount();
    gate.purchase = true;
    gate.framed = true;
    const b = await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await find(S['hero.queue']!);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(choice()).toBeNull();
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
    ['needs an invite (home)', { state: 'invite', realm: 'all' }, 'now.blocked.invite'],
    ['servers full (home)', { state: 'capacity', realm: 'all' }, 'now.blocked.capacity'],
    ['check required (home)', { state: 'checkRequired', realm: 'all' }, 'now.blocked.checkRequired'],
    ['under review', { state: 'invite', realm: 'all', rules: setupFixtures('review') }, 'now.blocked.review'],
    ['on hold (later)', { state: 'invite', realm: 'all', rules: setupFixtures('held') }, 'now.blocked.held'],
    ['a failed read', { state: 'error' }, 'now.unread'],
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
    await find(S['now.loading']!);
    expect(choice()).toBeNull();
  });
});

describe('rendered: the paid plans in the topics\' place', () => {
  let shown: Awaited<ReturnType<typeof renderPage>> | null = null;
  const open = async (rules: FixtureRule[] = []) => {
    shown = await renderPage(page, { state: 'waitingMixed', realm: 'all', rules });
    await find(S['hero.queue']!);
    const button = await waitFor(() => {
      const b = skipButton();
      if (!b) throw new Error('no choice yet');
      return b;
    }, { timeout: 10000 });
    fireEvent.click(button);
    return waitFor(() => {
      const p = panel();
      if (!p || !within(p).queryByRole('link', { name: 'Choose Small' })) throw new Error('no plans yet');
      return p;
    }, { timeout: 10000 });
  };

  it('Skip the queue swaps the topics for the plans, cheapest first; Back to tour brings the topics and the choice back', async () => {
    const p = await open();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(choice()).toBeNull();
    // The large line says what the place is for now; Back brings the wait's line back (below).
    expect(screen.getByText('Choose a paid plan to start a server right away.')).toBeTruthy();
    expect(screen.queryByText(S['hero.queue']!)).toBeNull();
    expect(p.textContent).toContain(S['plans.notice']);
    const names = within(p).getAllByRole('link', { name: /^Choose / }).map((a) => a.textContent?.trim());
    expect(names).toEqual(['Choose Small', 'Choose Medium', 'Choose Large']);
    // The cheapest is marked as the lowest price, and its Choose is the one accent.
    const cards = [...p.querySelectorAll('[data-kit="plan-grid"] > *')] as HTMLElement[];
    expect(cards[0]?.textContent).toContain(S['plans.lowest']);
    expect(cards[1]?.textContent).not.toContain(S['plans.lowest']);
    expect(primaries()).toHaveLength(1);
    expect(primaries()[0]?.textContent).toContain('Choose Small');
    // The Getting started card stays beside it; the plans come first in reading order (in one column, right under the
    // large line).
    const plate = document.querySelector('[data-tour-plate]') as HTMLElement;
    expect(plate).toBeTruthy();
    expect(p.compareDocumentPosition(plate) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The focus moved to the way back (the button pressed is gone).
    const back = within(p).getByRole('button', { name: S['plans.back'] });
    expect(document.activeElement).toBe(back);
    fireEvent.click(back);
    await waitFor(() => expect(screen.getByRole('tablist')).toBeTruthy());
    expect(panel()).toBeNull();
    expect(choice()).toBeTruthy();
    expect(screen.getByText(S['hero.queue']!)).toBeTruthy();
    expect(document.activeElement).toBe(skipButton());
  });

  it('Choose <plan> opens Billing\'s own checkout for that plan version, coming back here when closed', async () => {
    const p = await open();
    const href = (name: string) => within(p).getByRole('link', { name }).getAttribute('href') ?? '';
    expect(href('Choose Small')).toContain(billing.checkout('buy', { plan: 'plan-plus-v2', exact: true, from: '/onboarding' }));
    expect(href('Choose Medium')).toContain(billing.checkout('buy', { plan: 'plan-pro-v2', exact: true, from: '/onboarding' }));
    expect(href('Choose Small')).toMatch(/[?&]checkout=buy(&|$)/);
    expect(within(p).getByRole('link', { name: S['plans.compare'] }).getAttribute('href')).toContain(billing.plans.split('#')[0]);
  });

  it('Monthly | Yearly: the real terms\' prices, and Choose opens the yearly checkout', async () => {
    const p = await open();
    expect(within(p).getAllByText('$12').length).toBeGreaterThan(0);
    const term = within(p).getByRole('radiogroup', { name: S['plans.term'] });
    fireEvent.click(within(term).getByRole('radio', { name: S['plans.yearly'] }));
    await waitFor(() => expect(within(p).getByRole('link', { name: 'Choose Small' }).getAttribute('href')).toContain(billing.checkout('buy', { plan: 'plan-plus-v2', exact: true, term: 12, from: '/onboarding' })));
    // One precision for the row: Medium's yearly figure has cents ($24.16), so every card keeps them.
    expect(within(p).getAllByText('$10.00').length).toBeGreaterThan(0);
    expect(within(p).getAllByText('$24.16').length).toBeGreaterThan(0);
    expect(p.textContent).toContain(S['plans.billedYearly']!.replace('{{total}}', '$120.00'));
  });

  it('no plan sells a yearly term: no Monthly | Yearly switch', async () => {
    await renderPage(page, { state: 'waitingMixed', realm: 'all', rules: [F.plansRule(F.PLANS.map((x) => ({ ...x, billing_terms: [x.billing_terms[0]] })))] });
    await find(S['hero.queue']!);
    fireEvent.click(await waitFor(() => must(skipButton(), 'choice'), { timeout: 10000 }));
    const p = await waitFor(() => must(panel(), 'panel'), { timeout: 10000 });
    await waitFor(() => expect(within(p).getByRole('link', { name: 'Choose Small' })).toBeTruthy());
    expect(within(p).queryByRole('radiogroup', { name: S['plans.term'] })).toBeNull();
  });

  it('the plans read failed: the plans say so with Try again, and the way back stays', async () => {
    await renderPage(page, { state: 'waitingMixed', realm: 'all', rules: [reply(plansRoute, answers.refused(500, 'SERVER_ERROR'))] });
    await find(S['hero.queue']!);
    fireEvent.click(await waitFor(() => must(skipButton(), 'choice'), { timeout: 10000 }));
    const p = await waitFor(() => must(panel(), 'panel'), { timeout: 10000 });
    await waitFor(() => expect(within(p).getByText(S['plans.loadErr']!)).toBeTruthy(), { timeout: 10000 });
    expect(within(p).queryByRole('link', { name: /^Choose / })).toBeNull();
    expect(within(p).getByRole('button', { name: S['plans.back'] })).toBeTruthy();
  });

  it('Back to tour comes back to the topic the person had picked', async () => {
    await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await find(S['hero.queue']!);
    const tabs = await screen.findByRole('tablist', undefined, { timeout: 10000 });
    const tab = within(tabs).getAllByRole('tab')[2]!;
    fireEvent.click(tab);
    await waitFor(() => expect(tab.getAttribute('aria-selected')).toBe('true'));
    fireEvent.click(must(skipButton(), 'choice'));
    const p = await waitFor(() => must(panel(), 'panel'), { timeout: 10000 });
    fireEvent.click(within(p).getByRole('button', { name: 'Back to tour' }));
    const again = await screen.findByRole('tablist', undefined, { timeout: 10000 });
    expect(within(again).getAllByRole('tab')[2]?.getAttribute('aria-selected')).toBe('true');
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
    expect(within(p).getAllByRole('link', { name: /^Choose / })).toHaveLength(3);
    await act(async () => { await shown!.queryClient.invalidateQueries(); });
    await waitFor(() => expect(within(must(panel(), 'panel')).getByText('The plans could not be loaded.')).toBeTruthy(), { timeout: 10000 });
    expect(within(must(panel(), 'panel')).queryByRole('link', { name: /^Choose / })).toBeNull();
    // Nor a term switch (or its offer) from the earlier read.
    expect(within(must(panel(), 'panel')).queryByRole('radiogroup')).toBeNull();
    expect(choice()).toBeNull();
  });

  it('yearly only on sale: each card says so and its Choose opens the yearly checkout; the line names no price', async () => {
    let n = 0;
    const yearly = [
      plan({ id: 'plan-plus-v2', family_id: 'fam-plus', price_cents_per_month: 1200, text: { title: 'Small' }, billing_terms: [rawTerm(1200, 12, 2)] }),
      plan({ id: 'plan-pro-v2', family_id: 'fam-pro', price_cents_per_month: 2900, text: { title: 'Medium' }, billing_terms: [rawTerm(2900, 12, 2)] }),
    ];
    await renderPage(page, { state: 'waitingMixed', realm: 'all', rules: [reply(plansRoute, () => { n += 1; return answers.ok({ data: { plans: yearly } }); })] });
    await find(S['hero.queue']!);
    await waitFor(() => expect(n).toBeGreaterThan(0), { timeout: 10000 });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(choice()?.textContent).toContain('Waiting stays free, and you keep your place.');
    expect(choice()?.textContent).not.toContain('$');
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
