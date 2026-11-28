// commerce.ts and the Hoody API under maintenance: its gate refuses a money send with 503 API_MAINTENANCE before any
// handler runs (api() marks it notApplied, never pending). A FIRST send refused so is a definite failure: nothing
// charged, the offer or plan not held, the key dropped, no "may have gone through". A resend of a kept key refused so
// proves nothing about its first send: it stays unknown with its key. One case per kind of purchase.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAttempt, createPurchase, marketPendingKept, pendingUpgrade, rentPendingFor, resetCommerce } from './commerce';
import { market as M } from './commerce-pure';
import { capture } from './ctx';
import { resetMaintenanceForTests } from './maintenance';
import { accepted } from './test/commerce-env';
import { boot, calls, onFetch, R1, settle, UID, type Call } from './test/env';

const MAINT = { status: 503, body: { statusCode: 503, error: 'API_MAINTENANCE', message: 'Hoody is under maintenance.', data: { reason: null, retry_after_seconds: 60 } } };
const offerRow = () => M.normalizeOfferRow({ id: 'off1', name: 'Offer', pricing_rules: { '30': 1000 }, hold_rules: { '30': 3 }, setup_fee_rules: {}, setup_fee_cents: 200 }, 0);
const stockRow = () => M.normalizeStockRow({ id: 'st1', name: 'Stock', pricing: { price_tiers: { '30': { price: '10.00', total_first_payment: '12.00', hold_days: 0 } } } }, 0);
const env = (data: unknown) => ({ status: 200, body: { data } });
const path = (u: string) => u.replace(/^https:\/\/[^/]+/, '').replace(/^\/api\/v1/, '');
const posts = () => calls.filter((c) => c.method !== 'GET');
const gets = (p: RegExp) => calls.filter((c) => c.method === 'GET' && p.test(path(c.url)));
const fakeLocks = () => {
  const tails = new Map<string, Promise<unknown>>();
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: { request: (n: string, a: unknown, b?: unknown) => {
      const fn = (typeof a === 'function' ? a : b) as () => unknown;
      const r = (tails.get(n) || Promise.resolve()).then(fn);
      tails.set(n, r.then(() => undefined, () => undefined));
      return r;
    } },
  });
};
const OK = (c: Call) => accepted(c, { buySub: 's1', state: 'active' });
const FAM = 'abcdef012345678901234567';
const router = (over: Record<string, (c: Call) => unknown> = {}) => (c: Call) => {
  const p = path(c.url).split('?')[0]!;
  const k = c.method + ' ' + p;
  if (over[k]) return over[k]!(c) as never;
  if (k === 'GET /users/auth/me') return env({ id: UID });
  if (c.method === 'GET' && /quote$/.test(p)) return env({ action: 'purchase', charge_cents: 900, price_cents_per_month: 900, term_months: 1, billed_months: 1, free_months: 0, discount_percent: 0, list_cents: 900, savings_cents: 0, effective_cents_per_month: 900 });
  return env(OK(c));
};

beforeEach(() => { boot({ realm: R1 }); resetCommerce(); resetMaintenanceForTests(); });
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); resetCommerce(); resetMaintenanceForTests(); Reflect.deleteProperty(navigator, 'locks'); });

describe('Market purchases refused for maintenance', () => {
  it('rent: failed at once, no ledger read, no hold, the words say maintenance', async () => {
    vi.useFakeTimers();
    onFetch((c) => (c.method === 'POST' ? MAINT : env([])));
    const p = createPurchase(stockRow(), '30');
    p.confirm(true);
    await vi.advanceTimersByTimeAsync(20000);
    expect(posts()).toHaveLength(1);
    expect(p.snapshot().state).toBe('failed');
    expect(gets(/^\/rentals/)).toEqual([]);
    expect(rentPendingFor(capture())).toEqual([]);
    expect(p.snapshot().failure).toMatchObject({ code: 'API_MAINTENANCE', status: 503 });
  });

  it('control: a rent answered a plain 503 still reconciles (reads /rentals)', async () => {
    vi.useFakeTimers();
    onFetch((c) => (c.method === 'POST' ? { status: 503, body: { error: 'SERVICE_UNAVAILABLE' } } : env([])));
    const p = createPurchase(stockRow(), '30');
    p.confirm(true);
    await vi.advanceTimersByTimeAsync(20000);
    expect(p.snapshot().state).not.toBe('failed');
    expect(gets(/^\/rentals/).length).toBeGreaterThan(0);
  });

  it('reserve: failed, no advisory read, the kept request and its offer hold dropped', async () => {
    onFetch((c) => (c.method === 'POST' ? MAINT : env([])));
    const p = createPurchase(offerRow(), '30');
    p.confirm(true);
    await settle(60);
    expect(posts()).toHaveLength(1);
    expect(p.snapshot().state).toBe('failed');
    expect(gets(/^\/reservations/)).toEqual([]);
    expect(marketPendingKept(UID, 'off1')).toBe(false);
    expect(p.snapshot().failure).toMatchObject({ code: 'API_MAINTENANCE' });
  });

  it('reserve resend of a kept key refused for maintenance stays unknown, the key kept', async () => {
    let n = 0;
    onFetch((c) => (c.method === 'POST' ? (++n === 1 ? { status: 500, body: {} } : MAINT) : env([])));
    const p = createPurchase(offerRow(), '30');
    p.confirm(true);
    await settle(60);
    expect(p.snapshot().state).toBe('indeterminate');
    expect(p.retry()).toBe(true);
    await settle(60);
    expect(posts()).toHaveLength(2);
    expect(posts()[1]!.body.idempotency_key).toBe(posts()[0]!.body.idempotency_key);
    expect(p.snapshot().state).toBe('indeterminate');
    expect(marketPendingKept(UID, 'off1')).toBe(true);
  });
});

describe('subserver attempts refused for maintenance', () => {
  beforeEach(() => fakeLocks());
  const cases = [
    ['buy', { plan: { id: 'p1', family_id: FAM }, title: 'Pro' }, 'POST /subserver-subscriptions', () => localStorage.getItem('hub_money_pending')],
    ['pay', { sub: { id: 's1' } }, 'POST /subserver-subscriptions/s1/pay', () => localStorage.getItem('hub_money_pending')],
    ['upgrade', { sub: { id: 's1' }, plan: { id: 'p2' } }, 'POST /subserver-subscriptions/s1/upgrade', () => (pendingUpgrade(UID, 's1') ? 'kept' : null)],
  ] as const;

  it.each(cases)('%s: a first send refused for maintenance goes back to the review, definitive, the key cleared', async (kind, target, route, held) => {
    onFetch(router({ [route]: () => MAINT }));
    const a = createAttempt(kind, target as never);
    await a.quote();
    const r = await a.confirm(true);
    expect(r).toMatchObject({ ok: false, reason: 'refused', definitive: true });
    expect(a.snapshot()).toMatchObject({ phase: 'review', key: null, pending: false });
    expect(a.snapshot().error).toMatchObject({ code: 'API_MAINTENANCE' });
    expect(a.snapshot().error!.kind).not.toBe('unknown');
    await settle();
    expect(held()).toBeNull();
  });

  it.each(cases)('%s: a resend of a kept key refused for maintenance stays unknown, the key kept', async (kind, target, route, held) => {
    onFetch(router({ [route]: () => ({ status: 500, body: {} }) }));
    const a = createAttempt(kind, target as never);
    await a.quote();
    expect(await a.confirm(true)).toMatchObject({ reason: 'unknown' });
    const key = a.snapshot().key;
    onFetch(router({ [route]: () => MAINT }));
    const again = await a.confirm(true);
    expect(again).toMatchObject({ ok: false, reason: 'unknown', key });
    expect(again).not.toMatchObject({ definitive: true });
    expect(posts().at(-1)!.body).toMatchObject({ idempotency_key: key });
    await settle();
    expect(held()).not.toBeNull();
  });
});
