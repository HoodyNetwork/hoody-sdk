// commerce.ts, a reserve that asks for automatic renewal (POST /offers/{id}/reserve with auto_renew and, when the
// renewal price differs from the first payment, auto_renew_max_cents): the choice is part of the request (kept with
// its key and sent again byte for byte), a refusal asking to confirm the renewal price carries that price, and a rent
// never sends it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setOtpPrompt } from './api';
import { createPurchase, marketPendingFor, resetCommerce } from './commerce';
import { market as M, renewalCentsFor } from './commerce-pure';
import { capture } from './ctx';
import { boot, calls, onFetch, R1, settle, UID } from './test/env';

const offerRaw = (id = 'off1') => ({ id, name: 'Offer', pricing_rules: { '30': 1000 }, hold_rules: { '30': 3 }, setup_fee_rules: {}, setup_fee_cents: 200 });
const stockRaw = (id = 'st1') => ({ id, name: 'Stock', pricing: { price_tiers: { '30': { price: '10.00', total_first_payment: '12.00', hold_days: 0 } } } });
const offerRow = (id = 'off1') => M.normalizeOfferRow(offerRaw(id), 0);
const stockRow = () => M.normalizeStockRow(stockRaw(), 0);
const env = (data: unknown) => ({ status: 200, body: { data } });
const posts = () => calls.filter((c) => c.method !== 'GET');
const kept = () => JSON.parse(localStorage.getItem('hub_market_pending') ?? '[]') as Record<string, unknown>[];

beforeEach(() => { boot({ realm: R1 }); resetCommerce(); });
afterEach(() => { setOtpPrompt(null); vi.restoreAllMocks(); resetCommerce(); });

describe('renewalCentsFor: what a renewal of an offer costs', () => {
  it('the list tier while a sale runs, the tier itself otherwise, never the setup fee; unknown when a sale hides it', () => {
    expect(renewalCentsFor(offerRow(), '30')).toBe(1000);
    const sale = M.normalizeOfferRow({ ...offerRaw(), pricing_rules: { '30': 800 }, list_pricing_rules: { '30': 1000 }, discount: { percent: 20 } }, 0);
    expect(renewalCentsFor(sale, '30')).toBe(1000);
    // A sale with no list price sent: the sale price is never shown as the renewal price.
    const hidden = M.normalizeOfferRow({ ...offerRaw(), pricing_rules: { '30': 800 }, discount: { percent: 20 } }, 0);
    expect(renewalCentsFor(hidden, '30')).toBeNull();
    expect(renewalCentsFor(offerRow(), '90')).toBeNull();
    expect(renewalCentsFor(stockRow(), '30')).toBeNull();
  });
});

describe('a reserve with automatic renewal', () => {
  it('sends auto_renew with the confirmed renewal price, and keeps both with the key while the outcome is unknown', async () => {
    onFetch((c) => (c.method === 'POST' ? { status: 500, body: {} } : env([])));
    const p = createPurchase(offerRow(), '30', { renew: { maxCents: 1000 } });
    p.confirm(true);
    await settle(60);
    expect(posts()[0]!.body).toMatchObject({ days: 30, max_charge_cents: 1200, auto_renew: true, auto_renew_max_cents: 1000 });
    expect(p.snapshot().state).toBe('indeterminate');
    expect(kept()[0]).toMatchObject({ auto_renew: true, auto_renew_max: 1000 });
    // The confirmed resend is the same request: the same key and the same renewal choice.
    expect(p.retry()).toBe(true);
    await settle(60);
    expect(posts()[1]!.body).toEqual(posts()[0]!.body);
  });

  it('without a price to confirm sends auto_renew alone; without the choice sends neither field', async () => {
    onFetch(() => env({ id: 'res1' }));
    createPurchase(offerRow(), '30', { renew: { maxCents: null } }).confirm(true);
    await settle();
    expect(posts()[0]!.body).toMatchObject({ auto_renew: true });
    expect(posts()[0]!.body).not.toHaveProperty('auto_renew_max_cents');
    calls.length = 0;
    createPurchase(offerRow('off2'), '30').confirm(true);
    await settle();
    expect(posts()[0]!.body).not.toHaveProperty('auto_renew');
  });

  it('AUTO_RENEW_CONFIRMATION_REQUIRED is a definite refusal that carries the renewal price; the key goes', async () => {
    onFetch(() => ({ status: 409, body: { error: 'AUTO_RENEW_CONFIRMATION_REQUIRED', data: { field: 'auto_renew_max_cents', auto_renew_price_cents: 1100 } } }));
    const p = createPurchase(offerRow(), '30', { renew: { maxCents: null } });
    p.confirm(true);
    await settle();
    expect(p.snapshot().state).toBe('failed');
    expect(p.snapshot().failure).toMatchObject({ code: 'AUTO_RENEW_CONFIRMATION_REQUIRED', renewCents: 1100 });
    expect(localStorage.getItem('hub_market_pending')).toBeNull();
  });

  it('a recovered request replays its own renewal choice', async () => {
    const entry = { user_id: UID, offer_id: 'off1', days: '30', ceiling: 1200, key: 'r'.repeat(20), at: 5, auto_renew: true, auto_renew_max: 1000 };
    localStorage.setItem('hub_market_pending', JSON.stringify([entry]));
    onFetch(() => env({ id: 'res1', replayed: true }));
    const p = createPurchase(offerRow(), '30', { recover: marketPendingFor(capture())[0] });
    expect(p.retry()).toBe(true);
    await settle();
    expect(posts()[0]!.body).toEqual({ days: 30, max_charge_cents: 1200, idempotency_key: entry.key, auto_renew: true, auto_renew_max_cents: 1000 });
  });

  it('a kept entry with a malformed renewal choice is not a request this browser sends', () => {
    for (const bad of [{ auto_renew: false }, { auto_renew: 'yes' }, { auto_renew_max: 1000 }, { auto_renew: true, auto_renew_max: -1 }]) {
      localStorage.setItem('hub_market_pending', JSON.stringify([{ user_id: UID, offer_id: 'off1', days: '30', ceiling: 1200, key: 'r'.repeat(20), at: 5, ...bad }]));
      expect(marketPendingFor(capture()), JSON.stringify(bad)).toEqual([]);
    }
  });

  it('a rent never sends the renewal choice', async () => {
    onFetch(() => env({ id: 'rent1' }));
    createPurchase(stockRow(), '30', { renew: { maxCents: 1000 } }).confirm(true);
    await settle();
    expect(posts()[0]!.body).toEqual({ rental_days: 30, max_charge_cents: 1200 });
  });
});
