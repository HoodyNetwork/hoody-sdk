// Vitest: a plan paid for one month, six months or a year, on the REAL core and the live hooks against a small shop with
// hoody.com's prices. For each term the card, the window, its pay button, the request and the receipt name one amount.
// Every amount is written out here, never worked out from the page's own code.
// eslint-disable-next-line no-restricted-imports -- a test harness mounting the billing page in the app's router, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a test harness mounting the billing page in the app's router, not page code
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { commerce } from '@core';
import { queryClient } from '@core/query';
import { envelope, path } from '@core/test/commerce-env';
import { boot, onFetch, settle, UID, type Call, type Reply } from '@core/test/env';
// eslint-disable-next-line hub/page-boundaries -- mounts the billing page in the app's router (as renderPage does), on the real core
import { buildRouter } from '../../../app/router';
import { resetUnknownCheckouts } from '../data';
import lineup from '../lineup/strings.en.json';
import page from '../page';
// eslint-disable-next-line hub/page-boundaries -- Plans is drawn by this folder: its test mounts that page
import plansPage from '../../plans/page';
import billing from '../strings.en.json';
import order from './strings.en.json';
import { findPaid, lineOf } from './order.testing';

vi.mock('../data', async (orig) => {
  const a: Record<string, unknown> = await orig();
  return { ...a, useCheckout: a.useCheckoutLive, useListing: a.useListingLive, useUnknownCheckouts: a.useUnknownCheckoutsLive, useTopUp: a.useTopUpLive, useTopUpHeld: a.useTopUpHeldLive, usePaymentReturn: a.usePaymentReturnLive };
});

const T = 90_000;
const WAIT = { timeout: 30_000 };
const CODE = 'YE30-7KQ4-M9XR';
const PAID: Record<number, string> = { 1: '2027-01-29T12:00:00Z', 6: '2027-06-29T12:00:00Z', 12: '2027-12-29T12:00:00Z' };
interface Plan { id: string; fam: string; title: string; ram: number; list: Record<number, number>; code: Record<number, number> }
/** Cents for the whole term, as Hoody sells them: six months 5% off, twelve 10% off; and with a 30% code. */
const PLANS: Plan[] = [
  { id: 'plus', fam: 'f00df00df00df00df00df00d', title: 'Plus', ram: 6, list: { 1: 1000, 6: 5700, 12: 10800 }, code: { 1: 700, 6: 3990, 12: 7560 } },
  { id: 'pro', fam: 'f2f2f2f2f2f2f2f2f2f2f2f2', title: 'Pro', ram: 16, list: { 1: 2500, 6: 14250, 12: 27000 }, code: { 1: 1750, 6: 9975, 12: 18900 } },
];
const OFF: Record<number, number> = { 1: 0, 6: 5, 12: 10 };
const termsOf = (charge: Record<number, number>) => [1, 6, 12].map((m) => ({
  term_months: m, billed_months: m, free_months: 0, discount_percent: OFF[m]!, list_cents: charge[1]! * m, charge_cents: charge[m]!,
  savings_cents: charge[1]! * m - charge[m]!, effective_cents_per_month: Math.floor(charge[m]! / m),
}));

let coded = false;
let wallet = '500.00';
const posts: Record<string, unknown>[] = [];
const ok = (data: unknown, total?: number): Reply => ({ status: 200, body: envelope(data, total) });
const priced = (p: Plan) => (coded ? p.code : p.list);

function answer(c: Call): Reply {
  const [route, qs] = path(c).split('?') as [string, string?];
  const query = new URLSearchParams(qs ?? '');
  if (c.method === 'POST') {
    const body = c.body as Record<string, unknown>;
    posts.push(body);
    const m = Number(body.term_months ?? 1);
    const p = PLANS.find((x) => x.id === body.plan_id)!;
    return { status: 201, body: envelope({
      operation: { id: 'op1', subscription_id: 'x9', kind: 'purchase', target_plan_id: p.id, result: null, charge_cents: priced(p)[m], created_at: '2026-12-29T12:00:00Z' },
      subscription: { id: 'x9', state: 'active', paid_through: PAID[m] }, replayed: false,
    }) };
  }
  if (route === '/users/auth/me') return ok({ id: UID, is_banned: false });
  if (route === '/subserver-plans') return ok({
    requested_locale: 'en',
    plans: PLANS.map((p) => ({
      id: p.id, family_id: p.fam, price_cents_per_month: priced(p)[1], hold_days: 7, sort_order: p.ram, text: { title: p.title }, max_bot_urls: 25,
      resources: { cpu_cores: p.ram / 2, ram_gb: p.ram, disk_limit_gb: 75, max_computers: 12 }, billing_terms: termsOf(priced(p)),
      sale: coded ? { percent_off: 30, list_price_cents_per_month: p.list[1], list_billing_terms: termsOf(p.list), code: CODE } : null,
    })),
    codes: coded ? [{ code: CODE, state: 'usable', used_at: null }] : [],
  });
  if (route === '/subserver-subscriptions') return ok([], 0);
  if (route === '/subserver-subscriptions/regions') return ok({ plan_id: query.get('plan_id'), regions: [{ region: 'de-fra', country: 'DE', city: 'Frankfurt', available: true }] });
  if (route === '/subserver-subscriptions/quote') {
    const p = PLANS.find((x) => x.id === query.get('plan_id'))!;
    const m = Number(query.get('term_months') ?? 1);
    return ok({ action: 'purchase', plan_id: p.id, price_cents_per_month: priced(p)[1], ...termsOf(priced(p)).find((x) => x.term_months === m)!, paid_through: PAID[m], cap: null, available: true });
  }
  if (route === '/wallet/balances') return ok({ general_balance: wallet, referral_credit: '0.00', referral_credit_owed: '0.00' });
  if (route === '/wallet/payment-availability') return ok({ card: { enabled: true, min_usd: 5, max_usd: 5000 }, crypto: { enabled: true, min_usd: 5, max_usd: 5000 } });
  if (route === '/rentals' || route === '/offers' || route === '/servers/available' || route === '/reservations') return ok([], 0);
  return { status: 404, body: { error: 'unmocked' } };
}

const flush = async (): Promise<void> => { for (let i = 0; i < 10; i++) await settle(); };
async function open(at: string) {
  const router = buildRouter([page, plansPage], { queryClient, shell: false, history: createMemoryHistory({ initialEntries: [at] }) });
  await act(async () => {
    render(createElement(QueryClientProvider, { client: queryClient }, createElement(RouterProvider, { router })));
    await router.load();
  });
  await act(flush);
  return router;
}
const plain = (el: Element) => (el.textContent ?? '').replace(/[\u2066-\u2069\u200e\u200f]/g, '');
const card = (id: string) => waitFor(() => {
  const el = document.querySelector<HTMLElement>(`[data-plan-id="${id}"]`);
  expect(el).not.toBeNull();
  return el!;
}, WAIT);
/** The window once it names this price on its pay button. */
async function windowAt(name: string, price: string) {
  const dialog = await screen.findByRole('dialog', {}, WAIT);
  await within(dialog).findByRole('button', { name: `Get ${name} for ${price}` }, WAIT);
  return dialog;
}
/** Ticks the agreement and presses the pay button with this price, looked up after the tick: the tick draws it anew. */
async function agreeAndPay(dialog: HTMLElement, name: string, price: string) {
  expect(within(dialog).getByRole('checkbox', { name: /^I understand/ })).toBeChecked();
  await userEvent.click(within(dialog).getByRole('button', { name: `Get ${name} for ${price}` }));
  await act(flush);
}

beforeEach(() => {
  commerce.resetCommerce();
  boot();
  queryClient.clear();
  resetUnknownCheckouts();
  posts.length = 0;
  coded = false;
  wallet = '500.00';
  onFetch(answer);
});
afterEach(() => commerce.resetCommerce());

const SWITCH: Record<number, string> = { 1: lineup['term.month'], 6: lineup['term.months_other'].replace('{{count}}', '6'), 12: lineup['term.year'] };
/** What the card says is paid, the window's exact amount, what the wallet is left with, and the day it is paid until. */
type Row = [name: string, id: string, months: number, card: string, price: string, after: string, until: string];

describe('one amount from the card to the receipt', () => {
  const run = async ([name, id, months, onCard, price, after, until]: Row, struck: string | null) => {
    const router = await open('/billing?view=plans');
    await card(id);
    // The switch on the page, where it does not stand on this term already.
    const pick = screen.getAllByRole('radio', { name: new RegExp(`^${SWITCH[months]}`) })[0]!;
    if (pick.getAttribute('aria-checked') !== 'true' && !(pick as HTMLInputElement).checked) await userEvent.click(pick);
    await waitFor(async () => expect(plain(await card(id))).toContain(onCard), WAIT);
    await userEvent.click(within(await card(id)).getByRole('button', { name: `Get ${name}` }));
    const dialog = await windowAt(name, price);
    const at = router.state.location.search as Record<string, unknown>;
    expect(Number(at.term ?? 1), 'the term in the address').toBe(months);
    expect(plain(within(dialog).getByRole('radio', { checked: true }).closest('label') ?? within(dialog).getByRole('radio', { checked: true }))).toContain(SWITCH[months]!.replace(/^6 months$/, '6'));
    expect(lineOf(dialog, order.today)).toHaveTextContent(struck ? `${struck} ${price}` : price);
    // The sum "Plan, Savings" stands only where it leads to the amount beside it: not under a struck price.
    if (months > 1 && !struck) expect(plain(dialog)).toContain(billing['buy.savings']);
    else expect(plain(dialog)).not.toContain(billing['buy.savings']);
    expect(lineOf(dialog, order.then)).toHaveTextContent(until);
    expect(lineOf(dialog, order.wallet)).toHaveTextContent(`$500.00, then ${after}`);
    expect(posts, 'nothing is sent before the press').toEqual([]);

    await agreeAndPay(dialog, name, price);
    await findPaid(struck ? `${struck} ${price}` : price);
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ plan_id: id, max_charge_cents: Math.round(Number(price.slice(1)) * 100) });
    expect(posts[0]!.term_months ?? 1).toBe(months);
  };

  it.each<Row>([
    ['Plus', 'plus', 1, '$10', '$10.00', '$490.00', 'Jan 29, 2027'],
    ['Plus', 'plus', 6, '$57', '$57.00', '$443.00', 'Jun 29, 2027'],
    ['Plus', 'plus', 12, '$108', '$108.00', '$392.00', 'Dec 29, 2027'],
    ['Pro', 'pro', 1, '$25', '$25.00', '$475.00', 'Jan 29, 2027'],
    ['Pro', 'pro', 6, '$142.50', '$142.50', '$357.50', 'Jun 29, 2027'],
    ['Pro', 'pro', 12, '$270', '$270.00', '$230.00', 'Dec 29, 2027'],
  ])('%s (%s) for %i month(s)', async (...row) => { await run(row, null); }, T);

  it.each<[...Row, string]>([
    ['Plus', 'plus', 1, '$7', '$7.00', '$493.00', 'Jan 29, 2027', '$10.00'],
    ['Plus', 'plus', 6, '$39.90', '$39.90', '$460.10', 'Jun 29, 2027', '$57.00'],
    ['Plus', 'plus', 12, '$75.60', '$75.60', '$424.40', 'Dec 29, 2027', '$108.00'],
    ['Pro', 'pro', 12, '$189', '$189.00', '$311.00', 'Dec 29, 2027', '$270.00'],
  ])('with a code: %s (%s) for %i month(s), the normal price of the same term struck', async (...all) => {
    coded = true;
    await run(all.slice(0, 7) as Row, all[7]);
  }, T);
});

describe('the term in the window', () => {
  it('another term chosen there: the amount, the button and the request follow, and the agreement stands ticked for it', async () => {
    await open('/billing?view=plans&checkout=buy&plan=plus&exact=true&term=12');
    const dialog = await windowAt('Plus', '$108.00');
    await userEvent.click(within(dialog).getAllByRole('radio')[1]!);
    const next = await windowAt('Plus', '$57.00');
    expect(lineOf(next, order.today)).toHaveTextContent('$57.00');
    await agreeAndPay(next, 'Plus', '$57.00');
    await findPaid('$57.00');
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ plan_id: 'plus', term_months: 6, max_charge_cents: 5700 });
  }, T);

  it('a year the wallet does not cover: the exact missing amount, and nothing can be sent', async () => {
    wallet = '42.50';
    await open('/billing?view=plans&checkout=buy&plan=pro&exact=true&term=12');
    const dialog = await windowAt('Pro', '$270.00');
    expect(lineOf(dialog, order.wallet)).toHaveTextContent('$227.50 missing');
    expect(within(lineOf(dialog, order.wallet)!).getByRole('button', { name: order['wallet.add'] })).toBeEnabled();
    await agreeAndPay(dialog, 'Pro', '$270.00');
    expect(posts).toEqual([]);
  }, T);
});
