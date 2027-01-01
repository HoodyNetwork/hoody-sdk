// A discount code on a machine in stock, on the REAL core and the live hooks, against a small shop that keeps the API's
// rules: a row's prices carry the code already, `sale.list_prices` holds the normal ones, `list_price`
// stands on a tier only where the machine's own offer is cheaper today and then names the renewal with the code taken off.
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
import { envelope, path, stockRaw } from '@core/test/commerce-env';
import { boot, onFetch, settle, UID, type Call, type Reply } from '@core/test/env';
// eslint-disable-next-line hub/page-boundaries -- mounts the billing page in the app's router (as renderPage does), on the real core
import { buildRouter } from '../../app/router';
import { resetUnknownCheckouts } from './data';
import lineup from './lineup/strings.en.json';
import order from './order/strings.en.json';
import page from './page';
// eslint-disable-next-line hub/page-boundaries -- Plans is drawn by this folder: its test mounts that page
import plansPage from '../plans/page';
import strings from './strings.en.json';

vi.mock('./data', async (orig) => {
  const a: Record<string, unknown> = await orig();
  return { ...a, useCheckout: a.useCheckoutLive, useListing: a.useListingLive, useUnknownCheckouts: a.useUnknownCheckoutsLive, useTopUp: a.useTopUpLive, useTopUpHeld: a.useTopUpHeldLive, usePaymentReturn: a.usePaymentReturnLive };
});

const T = 90_000;
const WAIT = { timeout: 30_000 };
const CODE = 'METAL-4QX7-T2HN';
const usd = (c: number) => (c / 100).toFixed(2);

interface Shop {
  /** The code's percent; null: the account has none. undefined: an API that sends no `sale` field. */
  code: number | null | undefined;
  /** The machine's own offer on the first payment, in percent. */
  offer: number;
  setup: number;
  /** What the next rent answers in place of renting. */
  refuse: 'SALE_CODE_STATE' | 'CHARGE_EXCEEDS_MAX' | null;
}
let S: Shop;
const NORMAL: Record<string, number> = { '30': 10000, '90': 27000 };
const calls: { method: string; route: string; body: Record<string, unknown> | null }[] = [];
const rents = () => calls.filter((c) => c.method === 'POST' && c.route.endsWith('/rent'));

/** The row as the API answers it. */
function machine() {
  const pct = S.code ?? 0;
  const tiers = Object.fromEntries(Object.entries(NORMAL).map(([d, list]) => {
    const renew = Math.round(list * (1 - pct / 100)), own = Math.round(list * (1 - S.offer / 100));
    const price = Math.min(renew, own);
    return [d, { price: usd(price), hold_days: 5, total_first_payment: usd(price + S.setup), ...(price < renew ? { list_price: usd(renew) } : {}) }];
  }));
  return stockRaw({
    pricing: { prices: Object.fromEntries(Object.entries(tiers).map(([d, x]) => [d, x.price])), setup_fee: usd(S.setup), setup_fee_cents: S.setup, price_tiers: tiers },
    specs: { cpu: { model: 'Xeon E5', cores: 8 }, ram: { capacity_gb: 32 }, disks: { total_gb: 500, config: [{ count: 1, capacity_gb: 500, type: 'SSD' }] }, network: {}, additional: { ipv4_count: 1 } },
    ...(S.code === undefined ? {} : { sale: S.code === null ? null : { percent_off: S.code, list_prices: Object.fromEntries(Object.entries(NORMAL).map(([d, c]) => [d, usd(c)])), code: CODE } }),
  });
}
const total = (days: string) => Math.round(Number(machine().pricing.price_tiers[days as '1']!.total_first_payment) * 100);
const ok = (data: unknown, n?: number): Reply => ({ status: 200, body: envelope(data, n) });

function answer(c: Call): Reply {
  const route = path(c).split('?')[0]!;
  const body = c.body as Record<string, unknown> | null;
  calls.push({ method: c.method, route, body });
  if (c.method === 'POST' && route.endsWith('/rent')) {
    const why = S.refuse;
    S.refuse = null;
    // Both mean the same for the account: its code is gone, and the next read says the normal price.
    if (why) S.code = null;
    if (why === 'SALE_CODE_STATE') return { status: 409, body: { statusCode: 409, error: why, code: why, message: 'This discount is no longer available. Check the price again. Nothing was charged.' } };
    const now = total(String(body?.rental_days));
    if (now > Number(body?.max_charge_cents)) return { status: 409, body: { statusCode: 409, error: 'CHARGE_EXCEEDS_MAX', code: 'CHARGE_EXCEEDS_MAX', message: 'The price changed.', data: { total_cents: now, rental_cents: now - S.setup, setup_fee_cents: S.setup } } };
    if (S.code) S.code = null;
    return { status: 201, body: { statusCode: 201, message: 'ok', data: { rental: { id: 'rr1', server_id: 's1', status: 'active' }, charged_cents: now } } };
  }
  if (route === '/users/auth/me') return ok({ id: UID, is_banned: false });
  if (route === '/subserver-plans') return ok({ requested_locale: 'en', plans: [{ id: 'plus', family_id: 'f00df00df00df00df00df00d', price_cents_per_month: 1000, hold_days: 7, text: { title: 'Plus' }, sale: null }], codes: S.code ? [{ code: CODE, state: 'usable', used_at: null }] : [] });
  if (route === '/subserver-subscriptions') return ok([], 0);
  if (route === '/wallet/balances') return ok({ general_balance: '900.00', referral_credit: '0.00', referral_credit_owed: '0.00' });
  if (route === '/wallet/payment-availability') return ok({ card: { enabled: true, min_usd: 5, max_usd: 5000 }, crypto: { enabled: true, min_usd: 5, max_usd: 5000 } });
  if (route === '/servers/available') return ok([machine()], 1);
  if (route === '/rentals' || route === '/offers' || route === '/reservations') return ok([], 0);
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
}
const words = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ');
const row = () => waitFor(() => {
  const el = document.getElementById('row-machine:s1');
  expect(el).not.toBeNull();
  return el!;
}, WAIT);
const line = (box: Element, name: string) => [...box.querySelectorAll('dl > div')].find((d) => words(d.querySelector('dt')) === name)?.querySelector('dd');
async function priced(amount: string): Promise<HTMLElement> {
  const d = await screen.findByRole('dialog', {}, WAIT);
  await waitFor(() => expect(within(d).getByRole('button', { name: /^Get this machine/ })).toHaveAccessibleName(new RegExp(amount.replace(/[$.]/g, '\\$&'))), WAIT);
  return d;
}
async function agreeAndPress(d: HTMLElement) {
  const box = await within(d).findByRole<HTMLInputElement>('checkbox', {}, WAIT);
  if (!box.checked) await userEvent.click(box);
  await userEvent.click(within(d).getByRole('button', { name: /^Get this machine/ }));
  await act(flush);
}

beforeEach(() => {
  commerce.resetCommerce();
  boot();
  queryClient.clear();
  resetUnknownCheckouts();
  calls.length = 0;
  S = { code: 5, offer: 0, setup: 0, refuse: null };
  onFetch(answer);
});
afterEach(() => commerce.resetCommerce());

const LIST = '/billing?view=plans';
const ORDER = '/billing?checkout=rent&item=s1&days=30';
const REDUCED = '5% off with your code';

describe('a machine in the list, and opened', () => {
  it('code only: the reduced price, the normal one struck, and the renewal at the reduced price', async () => {
    await open(LIST);
    const el = await row();
    expect(words(el)).toContain(`$95 $100 a month${REDUCED}`);
    expect(words(el.querySelector('del'))).toBe('$100');
    await userEvent.click(within(el).getByRole('button', { name: 'Xeon E5' }));
    await waitFor(() => expect(line(el, lineup['open.today'])).toBeTruthy(), WAIT);
    expect(words(line(el, lineup['open.today']))).toBe(`$100 $95${REDUCED}`);
    expect(words(line(el, lineup['open.then']))).toBe('$95 for 30 more days');
    expect(document.body.textContent).not.toContain('list price');
  }, T);

  it('the Bare metal card says the same', async () => {
    await open(LIST);
    await row();
    const card = screen.getByRole('region', { name: lineup.bare });
    expect(words(card.querySelector('del'))).toBe('$100');
    expect(words(card)).toContain(REDUCED);
  }, T);

  it('a percent with decimals', async () => {
    S.code = 2.5;
    await open(LIST);
    expect(words(await row())).toContain('2.5% off with your code');
  }, T);

  it('the machine\'s own offer only: as before, the list price afterwards', async () => {
    S.code = null; S.offer = 20;
    await open(LIST);
    const el = await row();
    expect(words(el)).toContain('$80 today, then the list price');
    expect(el.querySelector('del')).toBeNull();
    expect(words(el)).not.toContain('your code');
  }, T);

  it('both, the machine\'s own offer cheaper today: the renewal is the code\'s, never the list price', async () => {
    S.offer = 20;
    await open(LIST);
    const el = await row();
    // The code's words belong to the renewal, never to today's price, which is said once.
    expect(words(el)).toContain(`$80 a month$95 for 30 more days${REDUCED}`);
    expect(words(el).split('$80')).toHaveLength(2);
    expect(el.querySelector('del')).toBeNull();
    const card = screen.getByRole('region', { name: lineup.bare });
    expect(words(card)).toContain(`$80 a month$95 for 30 more days${REDUCED}`);
    expect(card.querySelector('del')).toBeNull();
    await userEvent.click(within(el).getByRole('button', { name: 'Xeon E5' }));
    await waitFor(() => expect(line(el, lineup['open.then'])).toBeTruthy(), WAIT);
    expect(words(line(el, lineup['open.today']))).toBe('$80');
    expect(words(line(el, lineup['open.then']))).toBe(`$95 for 30 more days${REDUCED}`);
    expect(document.body.textContent).not.toContain('list price');
  }, T);

  it('both, with a setup fee: today with its setup, then the renewal with the code', async () => {
    S.offer = 20; S.setup = 2500;
    await open(LIST);
    expect(words(await row())).toContain(`$80 a month$105 today, $25 is setup · $95 for 30 more days${REDUCED}`);
  }, T);

  it('both, the code cheaper today: the code\'s price, struck and renewed as with a code alone', async () => {
    S.offer = 3;
    await open(LIST);
    const el = await row();
    expect(words(el)).toContain(`$95 $100 a month${REDUCED}`);
    expect(document.body.textContent).not.toContain('list price');
  }, T);

  it.each([['an older API', undefined], ['no code', null]] as const)('%s: the normal price and nothing struck', async (_n, code) => {
    S.code = code;
    await open(LIST);
    const el = await row();
    expect(words(el)).toContain('$100 a month');
    expect(el.querySelector('del')).toBeNull();
    expect(words(el)).not.toContain('your code');
  }, T);
});

/** The price to keep it longer, named by how long that is. */
const MORE_DAYS = '30 more days';

describe('the order window', () => {
  it('code only, with a setup fee: the normal rental, what the code takes off and the setup add up to today; the reduced renewal; paid at that price', async () => {
    S.setup = 2500;
    await open(ORDER);
    const d = await priced('$120.00');
    await waitFor(() => expect(words(line(d, REDUCED))).toBe('−$5.00'), WAIT);
    expect(words(line(d, order['part.rental']))).toBe('$100.00');
    expect(words(line(d, order['part.setup']))).toBe('$25.00');
    expect(words(line(d, order.today))).toBe('$120.00');
    expect(words(line(d, MORE_DAYS))).toBe('$95.00');
    await agreeAndPress(d);
    expect(rents().map((c) => c.body)).toEqual([{ rental_days: 30, max_charge_cents: 12000 }]);
    // The code is used up: the machines are read again, at the normal price.
    await waitFor(() => expect(document.getElementById('row-machine:s1')?.querySelector('del') ?? null).toBeNull(), WAIT);
  }, T);

  it('both, the machine\'s own offer cheaper today: today\'s price alone, the code on the renewal', async () => {
    S.offer = 20;
    await open(ORDER);
    const d = await priced('$80.00');
    await waitFor(() => expect(words(line(d, MORE_DAYS)?.parentElement)).toBe(`${MORE_DAYS}$95.00${REDUCED}`), WAIT);
    expect(words(line(d, order.today))).toBe('$80.00');
    expect(line(d, REDUCED)).toBeFalsy();
  }, T);

  it('the machine\'s own offer only: at the list price afterwards', async () => {
    S.code = null; S.offer = 20;
    await open(ORDER);
    const d = await priced('$80.00');
    await waitFor(() => expect(words(line(d, MORE_DAYS))).toBe(order['then.sale']), WAIT);
  }, T);

  it.each([['used up in the same second', 'SALE_CODE_STATE'], ['ended while the window was open', 'CHARGE_EXCEEDS_MAX']] as const)('the code %s: nothing charged, the normal price to agree to, and that is what is sent', async (_n, refuse) => {
    S.refuse = refuse;
    await open(ORDER);
    let d = await priced('$95.00');
    await agreeAndPress(d);
    expect(rents()).toHaveLength(1);
    d = await priced('$100.00');
    expect(words(d)).toContain('Nothing was charged.');
    expect(words(d)).not.toContain('nothing appears to have been charged');
    await waitFor(() => expect(line(d, REDUCED)).toBeFalsy(), WAIT);
    await waitFor(() => expect(words(d)).toContain(strings['sale.over']), WAIT);
    expect(words(line(d, MORE_DAYS))).toBe('$100.00');
    expect(within(d).getByRole('checkbox')).not.toBeChecked();
    await agreeAndPress(d);
    expect(rents().map((c) => c.body?.max_charge_cents)).toEqual([9500, 10000]);
  }, T);

  it('a code typed there says that it is for bare metal', async () => {
    await open(ORDER);
    const d = await priced('$95.00');
    await userEvent.click(within(d).getByRole('button', { name: strings['code.title'] }));
    await userEvent.type(within(d).getByLabelText(strings['code.label']), CODE);
    await userEvent.click(within(d).getByRole('button', { name: strings['code.check'] }));
    await waitFor(() => expect(words(d)).toContain(`Your code ${CODE} takes 5% off Bare metal.`), WAIT);
  }, T);
});
