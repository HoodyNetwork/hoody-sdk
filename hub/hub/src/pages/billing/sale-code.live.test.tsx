// Discount codes on Billing, on the REAL core and the live hooks, against a small shop that keeps the API's rules: with a
// usable code the plan list holds the reduced version in place of the normal one, only the listed version can be bought, a
// purchase uses the code up, and an upgrade quote answers with the version that server may move to.
// eslint-disable-next-line no-restricted-imports -- a test harness mounting the billing page in the app's router, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a test harness mounting the billing page in the app's router, not page code
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { commerce } from '@core';
import { queryClient } from '@core/query';
import { envelope, path } from '@core/test/commerce-env';
import { boot, onFetch, settle, UID, type Call, type Reply } from '@core/test/env';
// eslint-disable-next-line hub/page-boundaries -- mounts the billing page in the app's router (as renderPage does), on the real core
import { buildRouter } from '../../app/router';
import { resetUnknownCheckouts } from './data';
import page from './page';
import strings from './strings.en.json';

vi.mock('./data', async (orig) => {
  const a: Record<string, unknown> = await orig();
  return { ...a, useCheckout: a.useCheckoutLive, useListing: a.useListingLive, useUnknownCheckouts: a.useUnknownCheckoutsLive, useTopUp: a.useTopUpLive, useTopUpHeld: a.useTopUpHeldLive, usePaymentReturn: a.usePaymentReturnLive };
});

const T = 90_000;
const WAIT = { timeout: 30_000 };
const CODE = 'YE30-7KQ4-M9XR';
const FAM = 'f00df00df00df00df00df00d';
const FAM2 = 'f2f2f2f2f2f2f2f2f2f2f2f2';
const SUBID = '6500000000000000000000a1';
const term = (months: number, charge: number, list: number) => ({
  term_months: months, billed_months: months, free_months: 0, discount_percent: Math.round((100 * (list - charge)) / list), list_cents: list,
  charge_cents: charge, savings_cents: list - charge, effective_cents_per_month: Math.floor(charge / months),
});
interface V { id: string; fam: string; title: string; price: number; six: number; year: number; ram: number; bots: number }
const VERSIONS: V[] = [
  { id: 'plus-n', fam: FAM, title: 'Plus', price: 1000, six: 5700, year: 10800, ram: 6, bots: 25 },
  { id: 'plus-s', fam: FAM, title: 'Plus', price: 700, six: 3990, year: 7560, ram: 6, bots: 25 },
  { id: 'pro-n', fam: FAM2, title: 'Pro', price: 2500, six: 14250, year: 27000, ram: 16, bots: 250 },
  { id: 'pro-s', fam: FAM2, title: 'Pro', price: 1750, six: 9975, year: 18900, ram: 16, bots: 250 },
];
const v = (id: string): V => VERSIONS.find((x) => x.id === id)!;
const termsOf = (x: V) => [term(1, x.price, x.price), term(6, x.six, x.price * 6), term(12, x.year, x.price * 12)];
const resources = (x: V) => ({ cpu_cores: x.ram / 2, ram_gb: x.ram, disk_limit_gb: 75, max_computers: 12 });

interface Shop {
  /** The account's usable codes; the first is used by the next purchase. null: an API without codes. */
  codes: { code: string; state: string; used_at: string | null }[] | null;
  /** The sale: off, its versions can't be bought and no list shows them. */
  open: boolean;
  /** What the upgrade quote moves the server to. */
  upTo: string;
  /** The upgrade quote describes the version it priced (an older API does not). */
  upDescribed: boolean;
  /** A lost answer: the next POST answers 500. */
  lose: boolean;
  /** The version the account's server runs. */
  own: 'plus-n' | 'plus-s';
  /** The plan list can not be read. */
  down?: boolean;
  keys: Map<string, Reply>;
}
let S: Shop;
const calls: { method: string; route: string; query: URLSearchParams; body: Record<string, unknown> | null }[] = [];
const posts = () => calls.filter((c) => c.method === 'POST');
const gets = (route: string) => calls.filter((c) => c.method === 'GET' && c.route === route);
const reduced = () => S.open && !!S.codes?.some((c) => c.state === 'usable');
const sold = (id: string): boolean => (reduced() ? id.endsWith('-s') : id.endsWith('-n'));
const listed = () => VERSIONS.filter((x) => sold(x.id)).map((x) => {
  const n = v(x.id.replace(/-s$/, '-n'));
  return {
    id: x.id, family_id: x.fam, price_cents_per_month: x.price, hold_days: 7, sort_order: x.ram, text: { title: x.title }, max_bot_urls: x.bots,
    resources: resources(x), billing_terms: termsOf(x),
    ...(S.codes ? { sale: x === n ? null : { percent_off: 30, list_price_cents_per_month: n.price, list_billing_terms: termsOf(n), code: S.codes.find((c) => c.state === 'usable')!.code } } : {}),
  };
});
const ok = (data: unknown, total?: number): Reply => ({ status: 200, body: envelope(data, total) });
const refused = (id: unknown): Reply => ({ status: 409, body: { error: 'PLAN_NOT_AVAILABLE', message: 'This plan is not available.', data: { plan_id: id } } });
const row = () => ({ id: SUBID, state: 'active', plan_id: S.own, plan: { family_id: FAM, title: 'Plus', price_cents_per_month: v(S.own).price, resources: resources(v(S.own)) }, server_name: 'srv-one', paid_through: '2099-01-15T00:00:00Z', created_at: '2026-12-01T00:00:00Z', auto_renew: true, active_operation_id: null });

function answer(c: Call): Reply {
  const [route, qs] = path(c).split('?') as [string, string?];
  const query = new URLSearchParams(qs ?? '');
  const body = c.body as Record<string, unknown> | null;
  calls.push({ method: c.method, route, query, body });
  if (c.method === 'POST') {
    const key = String(body?.idempotency_key);
    const before = S.keys.get(key);
    if (before) return before;
    const run = (): Reply => {
      const id = String(body?.plan_id);
      if (route.endsWith('/upgrade')) {
        if (id !== S.upTo) return refused(id);
        return { status: 202, body: envelope({ operation: { id: 'op2', subscription_id: SUBID, kind: 'upgrade', target_plan_id: id, result: null, charge_cents: 750, created_at: '2026-12-27T10:00:00Z' }, subscription: { id: SUBID, state: 'active' }, replayed: false }) };
      }
      if (!sold(id)) return refused(id);
      const used = S.codes?.find((x) => x.state === 'usable');
      if (used && id.endsWith('-s')) Object.assign(used, { state: 'used', used_at: '2026-12-27T10:00:00.000Z' });
      return { status: 201, body: envelope({ operation: { id: 'op1', subscription_id: 'x9', kind: 'purchase', target_plan_id: id, result: null, charge_cents: v(id).price, created_at: '2026-12-27T10:00:00Z' }, subscription: { id: 'x9', state: 'active', paid_through: '2027-01-27T00:00:00Z' }, replayed: false }) };
    };
    const r = run();
    S.keys.set(key, r);
    if (S.lose) {
      S.lose = false;
      return { status: 500, body: { error: 'X' } };
    }
    return r;
  }
  if (route === '/users/auth/me') return ok({ id: UID, is_banned: false });
  if (route === '/subserver-plans' && S.down) return { status: 503, body: { error: 'SERVICE_UNAVAILABLE' } };
  if (route === '/subserver-plans') return ok({ requested_locale: 'en', plans: listed(), ...(S.codes ? { codes: S.codes } : {}) });
  if (route === '/subserver-subscriptions') return ok([row()], 1);
  if (route === '/subserver-subscriptions/regions') return sold(query.get('plan_id')!) ? ok({ plan_id: query.get('plan_id'), regions: [{ region: 'de-fra', country: 'DE', city: 'Frankfurt', available: true }] }) : refused(query.get('plan_id'));
  if (route === '/subserver-subscriptions/quote') {
    const id = query.get('plan_id')!;
    if (!sold(id)) return refused(id);
    const x = v(id);
    const m = Number(query.get('term_months') ?? 1);
    return ok({ action: 'purchase', plan_id: id, price_cents_per_month: x.price, ...termsOf(x).find((y) => y.term_months === m)!, paid_through: '2027-01-27T00:00:00Z', cap: null, available: true });
  }
  if (route === `/subserver-subscriptions/${SUBID}/quote`) {
    const x = v(S.upTo);
    return ok({
      action: 'upgrade', subscription_id: SUBID, plan_id: S.upTo, charge_cents: x.price - 1000, paid_through: '2099-01-15T00:00:00Z', term_months: 1, renewal_term_months: 1, renewal_charge_cents: x.price, falls_back_to_monthly: false,
      ...(S.upDescribed ? { price_cents_per_month: x.price, resources: { ...resources(x), ram_gb: 24 }, max_bot_urls: x.bots, max_proxy_aliases: 50, max_storage_shares: 5, ai_tier: 'pro' } : {}),
    });
  }
  if (route === '/wallet/balances') return ok({ general_balance: '100.00', referral_credit: '0.00', referral_credit_owed: '0.00' });
  if (route === '/wallet/payment-availability') return ok({ card: { enabled: true, min_usd: 5, max_usd: 5000 }, crypto: { enabled: true, min_usd: 5, max_usd: 5000 } });
  if (route === '/rentals' || route === '/offers' || route === '/servers/available' || route === '/reservations') return ok([], 0);
  return { status: 404, body: { error: 'unmocked' } };
}

const flush = async (): Promise<void> => { for (let i = 0; i < 10; i++) await settle(); };
async function open(at: string) {
  const router = buildRouter([page], { queryClient, shell: false, history: createMemoryHistory({ initialEntries: [at] }) });
  await act(async () => {
    render(createElement(QueryClientProvider, { client: queryClient }, createElement(RouterProvider, { router })));
    await router.load();
  });
  await act(flush);
  return router;
}
const dialog = () => screen.findByRole('dialog', {}, WAIT);
const text = (el: Element) => el.textContent ?? '';
const card = async (id: string): Promise<HTMLElement> => waitFor(() => {
  const el = document.querySelector<HTMLElement>(`[data-plan-id="${id}"]`);
  expect(el).not.toBeNull();
  return el!;
}, WAIT);
async function agreeAndPress(d: HTMLElement, name: RegExp | string) {
  await userEvent.click(await within(d).findByRole('checkbox', {}, WAIT));
  await userEvent.click(within(d).getByRole('button', { name }));
  await act(flush);
}
const used = (price: string, list: string) => strings['sale.code'].replace('{{code}}', CODE).replace('{{price}}', price).replace('{{list}}', list);

beforeEach(() => {
  commerce.resetCommerce();
  boot();
  queryClient.clear();
  resetUnknownCheckouts();
  calls.length = 0;
  S = { codes: [{ code: CODE, state: 'usable', used_at: null }], open: true, upTo: 'pro-n', own: 'plus-n', upDescribed: true, lose: false, keys: new Map() };
  onFetch(answer);
});
afterEach(() => commerce.resetCommerce());

describe('the plan list', () => {
  it('with a code: the reduced price, the normal one struck, and the code named as the reason', async () => {
    await open('/billing');
    const plus = await card('plus-s');
    expect(text(plus)).toContain('$7.00');
    expect(plus.querySelector('del')).toHaveTextContent('$10.00');
    expect(text(plus)).toContain('30% off with your code');
    expect((await card('pro-s')).querySelector('del')).toHaveTextContent('$25.00');
  }, T);

  it('without a code: normal prices, nothing struck, no reduction', async () => {
    S.codes = [];
    await open('/billing');
    const plus = await card('plus-n');
    expect(text(plus)).toContain('$10');
    expect(plus.querySelector('del')).toBeNull();
    expect(document.body.textContent).not.toContain('with your code');
    expect(screen.getByRole('button', { name: strings['code.title'] })).toBeInTheDocument();
  }, T);

  it('an API that knows no codes: no field to ask about one', async () => {
    S.codes = null;
    await open('/billing');
    await card('plus-n');
    expect(screen.queryByRole('button', { name: strings['code.title'] })).toBeNull();
  }, T);

  it('a normal server while a code is there: its plan is the current one, and only the bigger plan is an upgrade', async () => {
    await open(`/billing?sub=${SUBID}`);
    const plus = await card('plus-s');
    expect(text(plus)).toContain(strings['plans.currentPlan']);
    expect(text(plus)).toContain('is on this plan, paid until');
    expect(text(plus)).not.toContain('Not an upgrade');
    expect(within(await card('pro-s')).getByRole('button', { name: /Pro/ })).toBeEnabled();
  }, T);

  it.each([['the code used', true], ['the sale over', false]] as const)('a server bought in the sale, %s: its plan stays the current one', async (_n, on) => {
    S.codes = [{ code: CODE, state: on ? 'used' : 'ended', used_at: on ? '2026-12-27T10:00:00.000Z' : null }];
    S.open = on;
    S.own = 'plus-s';
    await open(`/billing?sub=${SUBID}`);
    const plus = await card('plus-n');
    expect(text(plus)).toContain(strings['plans.currentPlan']);
    expect(text(plus)).not.toContain('Not an upgrade');
    expect(within(await card('pro-n')).getByRole('button', { name: /Pro/ })).toBeEnabled();
  }, T);

  it('the same server with no server picked: counted on its plan', async () => {
    S.codes = [];
    S.own = 'plus-s';
    await open('/billing');
    await waitFor(async () => expect(text(await card('plus-n'))).toContain('1 on this plan'), WAIT);
    expect(text(await card('pro-n'))).not.toContain('1 on this plan');
  }, T);

  it('for an upgrade the cards show the normal prices: an upgrade never uses a code', async () => {
    await open(`/billing?sub=${SUBID}`);
    const pro = await card('pro-s');
    expect(text(pro)).toContain('$25');
    expect(text(pro)).not.toContain('$17.50');
    expect(document.body.textContent).not.toContain('$17.50');
  }, T);
});

describe('buying with a code', () => {
  it('names the code and both prices, buys the listed version, keeps the receipt, and reads the plans again', async () => {
    await open('/billing?checkout=buy&plan=plus-s&exact=true');
    const d = await dialog();
    await within(d).findByText(used('$7.00', '$10.00'), {}, WAIT);
    const before = gets('/subserver-plans').length;
    await agreeAndPress(d, /^Buy Plus for \$7\.00/);
    await waitFor(() => expect(posts()).toHaveLength(1), WAIT);
    expect(posts()[0]!.body).toMatchObject({ plan_id: 'plus-s', max_charge_cents: 700 });
    await waitFor(() => expect(document.querySelector('[data-phase]')?.getAttribute('data-phase')).toBe('done'), WAIT);
    // The code is used: the list has the normal version now, and the page behind says so.
    await card('plus-n');
    expect(gets('/subserver-plans').length).toBeGreaterThan(before);
    await act(flush);
    expect(document.querySelector('[data-phase]')?.getAttribute('data-phase')).toBe('done');
    expect(text(await dialog())).not.toContain(strings['co.planGone']);
    expect(posts()).toHaveLength(1);
  }, T);

  it('the same from a family link (the website\'s, or the way back from Add funds)', async () => {
    await open(`/billing?checkout=buy&plan=${FAM}`);
    const d = await dialog();
    await within(d).findByText(used('$7.00', '$10.00'), {}, WAIT);
    await agreeAndPress(d, /^Buy Plus for \$7\.00/);
    await waitFor(() => expect(document.querySelector('[data-phase]')?.getAttribute('data-phase')).toBe('done'), WAIT);
    await card('plus-n');
    await act(flush);
    expect(document.querySelector('[data-phase]')?.getAttribute('data-phase')).toBe('done');
    expect(posts()).toHaveLength(1);
  }, T);

  it('on a longer term both amounts are that term\'s', async () => {
    await open('/billing?checkout=buy&plan=plus-s&exact=true&term=12');
    const d = await dialog();
    await within(d).findByText(/\$75\.60 instead of \$108\.00 for 12 months\. For as long as you keep the plan, the monthly price is \$7\.00 instead of \$10\.00\./, {}, WAIT);
  }, T);

  it('the sale ends while the drawer is open: nothing is bought at another price; the normal price is read, said and agreed to anew, under a new key', async () => {
    await open('/billing?checkout=buy&plan=plus-s&exact=true');
    const d = await dialog();
    await within(d).findByText(used('$7.00', '$10.00'), {}, WAIT);
    S.open = false;
    await agreeAndPress(d, /^Buy Plus for \$7\.00/);
    await within(d).findByRole('button', { name: /^Buy Plus for \$10\.00/ }, WAIT);
    expect(text(d)).toContain(strings['sale.over']);
    expect(text(d)).not.toContain(CODE);
    expect(within(d).getByRole('checkbox')).not.toBeChecked();
    expect(posts()).toHaveLength(1);
    await agreeAndPress(d, /^Buy Plus for \$10\.00/);
    await waitFor(() => expect(posts()).toHaveLength(2), WAIT);
    expect(posts()[1]!.body).toMatchObject({ plan_id: 'plus-n', max_charge_cents: 1000 });
    expect(posts()[1]!.body!.idempotency_key).not.toBe(posts()[0]!.body!.idempotency_key);
  }, T);

  it('the version is refused at its price read: the plans are read again and the normal price stands', async () => {
    await open('/billing');
    await card('plus-s');
    S.open = false;
    await userEvent.click(within(await card('plus-s')).getByRole('button', { name: /Plus/ }));
    const d = await dialog();
    await within(d).findByRole('button', { name: /^Buy Plus for \$10\.00/ }, WAIT);
    expect(text(d)).toContain(strings['sale.over']);
    expect(posts()).toEqual([]);
  }, T);

  it('an old tab names the normal version after a code arrived: the reduced version takes its place', async () => {
    S.codes = [];
    await open('/billing');
    await card('plus-n');
    S.codes = [{ code: CODE, state: 'usable', used_at: null }];
    await userEvent.click(within(await card('plus-n')).getByRole('button', { name: /Plus/ }));
    const d = await dialog();
    await within(d).findByText(used('$7.00', '$10.00'), {}, WAIT);
    await within(d).findByRole('button', { name: /^Buy Plus for \$7\.00/ }, WAIT);
  }, T);

  // The page is loaded again, or an older tab's link opened, after the list changed: nothing the drawer remembers.
  it.each([
    ['the sale is over', 'plus-s', false, '$10.00'],
    ['a code arrived', 'plus-n', true, '$7.00'],
  ] as const)('a reload of the drawer once %s: the plan opens at today\'s price, agreed to anew', async (_n, id, on, price) => {
    S.open = on;
    await open(`/billing?checkout=buy&plan=${id}&exact=true&family=${FAM}`);
    const d = await dialog();
    await within(d).findByRole('button', { name: new RegExp(`^Buy Plus for \\${price}`) }, WAIT);
    expect(text(d)).not.toContain(strings['co.planGone']);
    expect(within(d).getByRole('checkbox')).not.toBeChecked();
    await agreeAndPress(d, new RegExp(`^Buy Plus for \\${price}`));
    await waitFor(() => expect(posts()).toHaveLength(1), WAIT);
    expect(posts()[0]!.body).toMatchObject({ plan_id: on ? 'plus-s' : 'plus-n', max_charge_cents: on ? 700 : 1000 });
  }, T);

  it('a card pressed at the code\'s price, the sale over since: the drawer says why it shows the normal one; without a code it says nothing', async () => {
    S.open = false;
    await open(`/billing?checkout=buy&plan=plus-s&exact=true&family=${FAM}&sale=true`);
    const d = await dialog();
    await within(d).findByRole('button', { name: /^Buy Plus for \$10\.00/ }, WAIT);
    expect(text(d)).toContain(strings['sale.over']);
    cleanup();
    await open(`/billing?checkout=buy&plan=plus-n&exact=true&family=${FAM}`);
    const n = await dialog();
    await within(n).findByRole('button', { name: /^Buy Plus for \$10\.00/ }, WAIT);
    expect(text(n)).not.toContain(strings['sale.over']);
  }, T);

  it('a card pressed at the code\'s price, still on sale: the code named, no word of an ended price', async () => {
    await open(`/billing?checkout=buy&plan=plus-s&exact=true&family=${FAM}&sale=true`);
    const d = await dialog();
    await within(d).findByText(used('$7.00', '$10.00'), {}, WAIT);
    expect(text(d)).not.toContain(strings['sale.over']);
  }, T);

  it('the page\'s own link names the plan beside the version', async () => {
    const router = await open('/billing');
    await userEvent.click(within(await card('plus-s')).getByRole('button', { name: /Plus/ }));
    await dialog();
    expect(router.state.location.href).toContain(`plan=plus-s&exact=true&family=${FAM}&sale=true`);
  }, T);

  it('an API that knows no codes: a version off sale is gone, the plan named or not', async () => {
    S.codes = null;
    await open(`/billing?checkout=buy&plan=plus-s&exact=true&family=${FAM}`);
    await waitFor(async () => expect(text(await dialog())).toContain(strings['co.planGone']), WAIT);
  }, T);

  it.each([['exact', `plan=plus-s&exact=true&family=${FAM}`], ['family', `plan=${FAM}`]] as const)('a lost answer that used the last code, then a reload (%s link): the kept request is found and settles as the one purchase', async (_n, at) => {
    S.lose = true;
    const a = commerce.createAttempt('buy', { plan: { id: 'plus-s', family_id: FAM }, title: 'Plus' });
    await a.quote();
    expect(await a.confirm(true)).toMatchObject({ ok: false, reason: 'unknown' });
    a.dispose();
    expect(S.codes!.map((c) => c.state)).toEqual(['used']);
    await open(`/billing?checkout=buy&${at}`);
    await waitFor(() => expect(document.querySelector('[data-phase]')?.getAttribute('data-phase')).toBe('unknown'), WAIT);
    expect(text(await dialog())).not.toContain(strings['co.planGone']);
    expect(within(await dialog()).queryByRole('button', { name: /^Buy Plus/ })).toBeNull();
    const b = commerce.createAttempt('buy', { plan: { id: 'plus-n', family_id: FAM }, title: 'Plus' });
    expect((await b.confirm(true)).ok).toBe(true);
    b.dispose();
    expect(posts().map((p) => [p.body!.plan_id, p.body!.max_charge_cents])).toEqual([['plus-s', 700], ['plus-s', 700]]);
    expect(new Set(posts().map((p) => p.body!.idempotency_key)).size).toBe(1);
    expect(S.keys.size).toBe(1);
  }, T);

  it('two codes, two purchases in a row: each names its own code, the third is at the normal price', async () => {
    const second = 'YE30-A2BC-D3EF';
    S.codes = [{ code: CODE, state: 'usable', used_at: null }, { code: second, state: 'usable', used_at: null }];
    for (const [code, price, id] of [[CODE, '$7.00', 'plus-s'], [second, '$7.00', 'plus-s'], [null, '$10.00', 'plus-n']] as const) {
      const n = posts().length;
      await open('/billing');
      await userEvent.click(within(await card(id)).getByRole('button', { name: /Plus/ }));
      const d = await dialog();
      await within(d).findByRole('button', { name: new RegExp(`^Buy Plus for \\${price}`) }, WAIT);
      if (code) expect(text(d)).toContain(code);
      else expect(text(d)).not.toContain('YE30-');
      await agreeAndPress(d, new RegExp(`^Buy Plus for \\${price}`));
      await waitFor(() => expect(document.querySelector('[data-phase]')?.getAttribute('data-phase')).toBe('done'), WAIT);
      expect(posts()).toHaveLength(n + 1);
      cleanup();
    }
    expect(posts().map((p) => p.body!.plan_id)).toEqual(['plus-s', 'plus-s', 'plus-n']);
    expect(new Set(posts().map((p) => p.body!.idempotency_key)).size).toBe(3);
    expect(S.codes.map((c) => c.state)).toEqual(['used', 'used']);
  }, T);

  it('a lost answer, then the sale over: sent again, the refusal under its key settles it instead of "not known" for ever', async () => {
    S.open = false;
    S.lose = true;
    const a = commerce.createAttempt('buy', { plan: { id: 'plus-s', family_id: FAM }, title: 'Plus' });
    S.open = true;
    await a.quote();
    S.open = false;
    expect(await a.confirm(true)).toMatchObject({ ok: false, reason: 'unknown' });
    expect(await a.confirm(true)).toMatchObject({ ok: false, reason: 'refused', definitive: true });
    expect(a.snapshot()).toMatchObject({ pending: false, key: null });
    a.dispose();
  }, T);
});

describe('an upgrade', () => {
  it('shows the price and the hardware of the version its quote priced, and sends that version', async () => {
    await open(`/billing?checkout=upgrade&sub=${SUBID}&plan=pro-s&exact=true`);
    const d = await dialog();
    await within(d).findByRole('checkbox', {}, WAIT);
    expect(text(d)).toContain('$25.00');
    expect(text(d)).not.toContain('$17.50');
    expect(text(d)).toContain('24\u00a0GB');
    await agreeAndPress(d, strings['up.confirm']);
    await waitFor(() => expect(document.querySelector('[data-phase]')?.getAttribute('data-phase')).toBe('done'), WAIT);
    expect(posts().map((c) => c.body!.plan_id)).toEqual(['pro-n']);
  }, T);

  it('a server bought in the sale after its end: the list has the normal Pro, the quote the reduced one', async () => {
    S.codes = [];
    S.upTo = 'pro-s';
    await open(`/billing?checkout=upgrade&sub=${SUBID}&plan=pro-n&exact=true`);
    const d = await dialog();
    await within(d).findByRole('checkbox', {}, WAIT);
    expect(text(d)).toContain('$17.50');
    expect(text(d)).not.toContain('$25.00');
    await agreeAndPress(d, strings['up.confirm']);
    await waitFor(() => expect(posts().map((c) => c.body!.plan_id)).toEqual(['pro-s']), WAIT);
  }, T);

  it('an API whose quote does not describe the version: the list\'s figures, as before', async () => {
    S.codes = null;
    S.upDescribed = false;
    await open(`/billing?checkout=upgrade&sub=${SUBID}&plan=pro-n&exact=true`);
    const d = await dialog();
    await within(d).findByRole('checkbox', {}, WAIT);
    expect(text(d)).toContain('$25.00');
    expect(text(d)).toContain('16\u00a0GB');
  }, T);

  it('a lost answer is found again from the plan it was opened for, and resent as it was', async () => {
    S.lose = true;
    const target = { sub: { id: SUBID }, plan: { id: 'pro-s', family_id: FAM2 }, title: 'Pro' };
    const a = commerce.createAttempt('upgrade', target);
    await a.quote();
    expect(await a.confirm(true)).toMatchObject({ ok: false, reason: 'unknown' });
    a.dispose();
    const b = commerce.createAttempt('upgrade', target);
    expect(b.snapshot()).toMatchObject({ pending: true, key: posts()[0]!.body!.idempotency_key });
    b.dispose();
    await open(`/billing?checkout=upgrade&sub=${SUBID}&plan=pro-s&exact=true`);
    await waitFor(() => expect(document.querySelector('[data-phase]')?.getAttribute('data-phase')).toBe('unknown'), WAIT);
    const c = commerce.createAttempt('upgrade', target);
    expect((await c.confirm(true)).ok).toBe(true);
    expect(posts().map((x) => [x.body!.idempotency_key, x.body!.plan_id])).toEqual([[posts()[0]!.body!.idempotency_key, 'pro-n'], [posts()[0]!.body!.idempotency_key, 'pro-n']]);
    c.dispose();
  }, T);
});

describe('Have a code?', () => {
  async function ask(typed: string) {
    await userEvent.click(await screen.findByRole('button', { name: strings['code.title'] }, WAIT));
    await userEvent.type(await screen.findByRole('textbox', { name: strings['code.label'] }, WAIT), typed);
    await userEvent.click(screen.getByRole('button', { name: strings['code.check'] }));
  }
  const said = (k: 'code.usable' | 'code.ended' | 'code.unavailable' | 'code.unknown') => screen.findByText(strings[k].replace('{{code}}', CODE), { selector: '[data-notice] *' }, WAIT);

  it('its own code, typed in small letters without dashes: applied already', async () => {
    await open('/billing');
    await ask(' ye30 7kq4m9xr ');
    await said('code.usable');
    expect(posts()).toEqual([]);
  }, T);
  it.each([['ended', 'code.ended'], ['unavailable', 'code.unavailable']] as const)('%s', async (state, k) => {
    S.codes = [{ code: CODE, state, used_at: null }];
    await open('/billing');
    await ask(CODE);
    await said(k);
  }, T);
  it('used: the day', async () => {
    S.codes = [{ code: CODE, state: 'used', used_at: '2026-12-29T10:00:00.000Z' }];
    await open('/billing');
    await ask(CODE);
    expect(await screen.findByText(new RegExp(`^Your code ${CODE} was used on .*29`), { selector: '[data-notice] *' }, WAIT)).toBeInTheDocument();
  }, T);
  it('not in this account: says to check it or to use the address of the email', async () => {
    await open('/billing');
    await ask('YE30-AAAA-BBBB');
    await said('code.unknown');
  }, T);
  it('the list can not be read: said, and Try again finds the code', async () => {
    await open('/billing');
    await card('plus-s');
    S.down = true;
    await ask(CODE);
    expect(await screen.findByText(strings['code.failed'], {}, WAIT)).toBeInTheDocument();
    S.down = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await said('code.usable');
  }, T);
  it('a code that became usable since the page was read: the prices above follow', async () => {
    S.codes = [];
    await open('/billing');
    await card('plus-n');
    S.codes = [{ code: CODE, state: 'usable', used_at: null }];
    await ask(CODE);
    await said('code.usable');
    await card('plus-s');
  }, T);
});
