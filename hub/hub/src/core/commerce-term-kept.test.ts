// Vitest: a kept purchase request resent and answered 409 BILLING_TERM_NOT_AVAILABLE is settled by it. The API checks
// the term after its replay check, in the same transaction and before any debit, and records the refusal under the key,
// so the refusal proves nothing ran: the key is released and the next Confirm is a new request. Without this, a kept
// resend would stay "may have gone through" for good (buy holds have no Stop tracking).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAttempt as realCreateAttempt, resetCommerce } from './commerce';
import { envelope, noLocks, path, posts, restoreStorage, shop, sleep, typedErr, uidOf, type Call, type Reply } from './test/commerce-env';

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const createAttempt = (...a: Parameters<typeof realCreateAttempt>) => {
  const x = realCreateAttempt(...a);
  return x as unknown as Omit<typeof x, 'confirm'> & { confirm: (...c: any[]) => Promise<Loose> }; // eslint-disable-line @typescript-eslint/no-explicit-any
};
beforeEach(() => { resetCommerce(); });
afterEach(() => { restoreStorage(); noLocks(); resetCommerce(); });

const FAM = 'f00df00df00df00df00df00d';
const PLAN = { id: 'v1', family_id: FAM, price_cents_per_month: 1500, hold_days: 7, text: { title: 'Small' } };
const DONE = { operation: { id: 'op1', subscription_id: 'x1', kind: 'purchase', target_plan_id: 'v1', result: null }, subscription: { id: 'x1', state: 'provisioning' }, replayed: false };
// The API's own yearly buy quote at $15/mo with 2 months free, as the API's quote answer carries it.
const YEARLY = { action: 'purchase', charge_cents: 15000, price_cents_per_month: 1500, term_months: 12, billed_months: 10, free_months: 2, discount_percent: 0, list_cents: 18000, savings_cents: 3000, effective_cents_per_month: 1250, available: true, region: null };
const stored = () => JSON.parse(localStorage.getItem('hub_money_pending') || '[]') as Loose[];
function buyShop(onPost: (c: Call, n: number) => Reply | Promise<Reply>) {
  let n = 0;
  return shop({ fetch: (c) => {
    const p = path(c);
    if (p.startsWith('/subserver-subscriptions/quote')) return { status: 200, body: envelope(YEARLY) };
    if (p === '/users/auth/me') return { status: 200, body: envelope({ id: uidOf(c) }) };
    if (c.method === 'POST') return onPost(c, ++n);
    return { status: 404, body: {} };
  } });
}

describe('a kept yearly purchase whose term stopped selling', () => {
  it('resent and answered 409 BILLING_TERM_NOT_AVAILABLE: refused for good, the key released, the next Confirm a new key', async () => {
    buyShop((_c, n) => (n === 1 ? { status: 0, network: true } : n === 2 ? typedErr(409, 'BILLING_TERM_NOT_AVAILABLE') : { status: 201, body: envelope(DONE) }));
    const a = createAttempt('buy', { plan: PLAN, termMonths: 12 });
    await a.quote();
    expect((await a.confirm(true)).reason).toBe('unknown');
    expect(stored().length).toBe(1);
    const r = await a.confirm(true);
    await sleep(10);
    expect(r).toMatchObject({ ok: false, reason: 'refused', definitive: true, kind: 'termGone' });
    expect(a.snapshot()).toMatchObject({ phase: 'review', pending: false });
    expect(stored().length).toBe(0);
    await a.quote();
    expect((await a.confirm(true)).ok).toBe(true);
    const k = posts().map((c) => c.body.idempotency_key);
    expect(k[0]).toBe(k[1]);
    expect(k[2]).not.toBe(k[1]);
    expect(posts().every((c) => c.body.term_months === 12)).toBe(true);
  });
});
