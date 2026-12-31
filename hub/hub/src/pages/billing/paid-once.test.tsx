// A payment that went through is never offered again: from the server's "accepted" on, whatever the reads after it do (slow,
// failed, or an older one that answers late), no page shows "Pay now" for that server, and one line says that it is paid.
// A later answer of the server always stands. The page runs in the app's router on the real core, as in recovery.test.tsx.
// Over a reload: core/paid.test.ts.
// eslint-disable-next-line no-restricted-imports -- a test harness mounting the billing page in the app's router, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a test harness mounting the billing page in the app's router, not page code
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { commerce } from '@core';
import { queryClient } from '@core/query';
import { accepted, envelope, path } from '@core/test/commerce-env';
import { boot, onFetch, settle, UID, type Call, type Reply } from '@core/test/env';
import { isOff } from '@app/testing';
// eslint-disable-next-line hub/page-boundaries -- mounts the billing page in the app's router (as renderPage does), on the real core
import { buildRouter } from '../../app/router';
import { resetUnknownCheckouts } from './data';
import page from './page';
import strings from './strings.en.json';
import paid from './parts/PaidBand.strings.en.json';

vi.mock('./data', async (orig) => {
  const a: Record<string, unknown> = await orig();
  return { ...a, useCheckout: a.useCheckoutLive, useListing: a.useListingLive, useUnknownCheckouts: a.useUnknownCheckoutsLive, useTopUp: a.useTopUpLive, useTopUpHeld: a.useTopUpHeldLive, usePaymentReturn: a.usePaymentReturnLive };
});

const T = 90_000;
const WAIT = { timeout: 30_000 };
const DAY = 86_400_000;
const iso = (days: number) => new Date(Date.now() + days * DAY).toISOString();
const SUB = '6500000000000000000000a1';
const PLUS = { id: 'v1', family_id: 'f00df00df00df00df00df00d', price_cents_per_month: 900, hold_days: 7, text: { title: 'Plus' } };
const row = (o: Record<string, unknown> = {}) => ({
  id: SUB, state: 'held', plan_id: 'v1', plan: { family_id: PLUS.family_id, title: 'Plus', price_cents_per_month: 900 }, server_name: 'srv-one',
  paid_through: iso(-2), delete_at: iso(5), created_at: iso(-60), auto_renew: false, active_operation_id: null, ...o,
});
const running = () => row({ state: 'active', paid_through: iso(28), delete_at: null });

type Answer = () => Reply | Promise<Reply>;
/** What the reads of the plans and of the wallet answer from now on. */
let subs: Answer;
let wallet: Answer;
let sent: string[] = [];
let router: ReturnType<typeof buildRouter>;
const ok = (data: unknown, total?: number): Reply => ({ status: 200, body: envelope(data, total) });
const down: Answer = () => ({ status: 500, body: { error: 'X' } });
const plansAre = (r: ReturnType<typeof row>): Answer => () => ok([r], 1);
const walletIs = (usd: string): Answer => () => ok({ general_balance: usd, referral_credit: '0.00', referral_credit_owed: '0.00' });

function answer(c: Call): Reply | Promise<Reply> {
  const route = path(c).split('?')[0]!;
  if (c.method !== 'GET' && c.method !== 'HEAD') {
    sent.push(route);
    return { status: 202, body: envelope(accepted(c, { state: 'held' })) };
  }
  if (route === '/subserver-subscriptions') return subs();
  if (route === '/wallet/balances') return wallet();
  if (route === '/users/auth/me') return ok({ id: UID, is_banned: false });
  if (route === '/subserver-plans' || route === '/meta/subserver-plans') return ok({ requested_locale: 'en', plans: [PLUS] });
  if (route.endsWith('/quote')) return ok({ action: 'pay', charge_cents: 900, price_cents_per_month: 900, term_months: 1, billed_months: 1, free_months: 0, discount_percent: 0, list_cents: 900, savings_cents: 0, effective_cents_per_month: 900, paid_through: iso(30) });
  if (route === `/subserver-subscriptions/${SUB}`) return ok(row());
  if (route === '/wallet/payment-availability') return ok({ card: { enabled: true, min_usd: 5, max_usd: 5000 }, crypto: { enabled: true, min_usd: 5, max_usd: 5000 } });
  if (route === '/rentals' || route === '/offers' || route === '/servers/available' || route === '/reservations') return ok([], 0);
  return { status: 404, body: { error: 'unmocked' } };
}

const flush = async () => { for (let i = 0; i < 10; i++) await settle(); };
/** Everything on the page that starts a payment, also behind an open window. */
const pays = () => [...document.querySelectorAll('button, a')].filter((x) => (x.textContent ?? '').trim() === strings['subs.payNow']);
const line = (kind: 'updating' | 'unread') => document.querySelector(`[data-band="paid-${kind}"]`);
const goTo = (to: string) => act(async () => { router.history.push(to); await flush(); });

/** Opens the Wallet with one unpaid server, pays for it in the window, and returns once the payment was accepted. */
async function pay(beforePress?: () => void): Promise<void> {
  router = buildRouter([page], { queryClient, shell: false, history: createMemoryHistory({ initialEntries: ['/billing?view=wallet'] }) });
  await act(async () => {
    render(createElement(QueryClientProvider, { client: queryClient }, createElement(RouterProvider, { router })));
    await router.load();
  });
  await waitFor(() => expect(pays().length).toBeGreaterThan(0), WAIT);
  await userEvent.click(pays()[0]!);
  const d = await screen.findByRole('dialog', {}, WAIT);
  for (const c of await within(d).findAllByRole('checkbox', {}, WAIT)) await userEvent.click(c);
  const confirm = await waitFor(() => {
    const b = within(d).getByRole('button', { name: /^(Confirm payment|Pay( \$|$))/ });
    expect(isOff(b)).toBe(false);
    return b;
  }, WAIT);
  beforePress?.();
  await userEvent.click(confirm);
  await waitFor(() => expect(sent).toEqual([`/subserver-subscriptions/${SUB}/pay`]), WAIT);
  await waitFor(() => expect(document.querySelector('[data-phase]')?.getAttribute('data-phase')).toBe('done'), WAIT);
  await act(flush);
}

beforeEach(() => {
  commerce.resetCommerce();
  boot();
  queryClient.clear();
  resetUnknownCheckouts();
  sent = [];
  subs = plansAre(row());
  wallet = walletIs('100.00');
  onFetch(answer);
});
afterEach(() => commerce.resetCommerce());

it('slow reads: paid and updating, on another page too; the answer stands once it is there', async () => {
  let late!: (r: Reply) => void;
  const slow = new Promise<Reply>((r) => { late = r; });
  await pay(() => { subs = () => slow; });
  expect(pays()).toEqual([]);
  expect(line('updating')).toHaveTextContent(paid.updating);
  await goTo('/billing?view=plans');
  expect(pays()).toEqual([]);
  expect(line('updating')).toHaveTextContent(paid.updating);
  await goTo('/billing?view=wallet');
  expect(pays()).toEqual([]);
  // The server says something new, here that it asks for a payment after all: that is what stands.
  await act(async () => { late(ok([row({ paid_through: iso(-1) })], 1)); await flush(); });
  await waitFor(() => expect(pays().length).toBeGreaterThan(0), WAIT);
  expect(line('updating')).toBeNull();
  expect(sent).toHaveLength(1);
}, T);

it('the read of the plans fails: it is paid, the page says so, and Try again only reads', async () => {
  await pay(() => { subs = down; });
  await waitFor(() => expect(line('unread')).toHaveTextContent(paid.failed), WAIT);
  expect(pays()).toEqual([]);
  expect(document.body.textContent).not.toMatch(/Deleted (after|on)/);
  await goTo('/billing?view=wallet');
  subs = plansAre(running());
  await userEvent.click(within(line('unread') as HTMLElement).getByRole('button', { name: paid.again }));
  await waitFor(() => { expect(line('unread')).toBeNull(); expect(line('updating')).toBeNull(); }, WAIT);
  expect(pays()).toEqual([]);
  expect(sent).toHaveLength(1);
}, T);

it('only the wallet cannot be read: the line stays until it can', async () => {
  await pay(() => { subs = plansAre(running()); wallet = down; });
  await waitFor(() => expect(line('unread')).toHaveTextContent(paid.failed), WAIT);
  await goTo('/billing?view=wallet');
  wallet = walletIs('91.00');
  await userEvent.click(within(line('unread') as HTMLElement).getByRole('button', { name: paid.again }));
  await waitFor(() => { expect(line('unread')).toBeNull(); expect(line('updating')).toBeNull(); }, WAIT);
}, T);

it('a read sent before the payment that answers after it brings nothing back', async () => {
  let old!: (r: Reply) => void;
  const early = new Promise<Reply>((r) => { old = r; });
  await pay(() => {
    subs = () => early;
    void queryClient.invalidateQueries({ predicate: (q) => q.queryKey.includes('subs') });
    subs = () => new Promise<Reply>(() => undefined);
  });
  await act(async () => { old(ok([row()], 1)); await flush(); });
  expect(pays()).toEqual([]);
}, T);
