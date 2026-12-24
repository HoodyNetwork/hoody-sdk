import { describe, expect, it } from 'vitest';
import { holdDaysOf, renewAnswerOf, renewOf, renewProves, renewRateLimited } from './renew-logic';

describe('holdDaysOf: the days a server is held after its rental ends', () => {
  const id = '7e0000000000000000000018';
  it('reads a whole number of days of the rental asked for, and nothing else', () => {
    expect(holdDaysOf({ data: { id, hold_days: 7 } }, id)).toBe(7);
    expect(holdDaysOf({ data: { id, hold_days: 1 } }, id)).toBe(1);
    for (const hold_days of [undefined, null, 0, -1, 2.5, '7', Number.NaN]) expect([hold_days, holdDaysOf({ data: { id, hold_days } }, id)]).toEqual([hold_days, null]);
    expect(holdDaysOf({ data: { id: '7e0000000000000000000019', hold_days: 7 } }, id)).toBeNull();
    expect(holdDaysOf(null, id)).toBeNull();
  });
});

const ID = '7e0000000000000000000018';
// The fields as GET /rentals and the switch's answer send them (rental-auto-renew.ts on the API).
const on = { auto_renew: true, auto_renew_term_days: 30, auto_renew_price_cents: 3500, auto_renew_needs_confirm: false, next_renewal_at: '2026-12-19T12:00:00.000Z' };
const off = { auto_renew: false, auto_renew_term_days: 30, auto_renew_price_cents: 3500, auto_renew_needs_confirm: false, next_renewal_at: null };

describe('renewOf: a rental row’s automatic renewal', () => {
  it('reads the real shapes: on, off, a new price to accept, no price for a token without billing read', () => {
    expect(renewOf(on)).toEqual({ on: true, termDays: 30, priceCents: 3500, needsConfirm: false, nextAt: on.next_renewal_at });
    expect(renewOf(off)).toEqual({ on: false, termDays: 30, priceCents: 3500, needsConfirm: false, nextAt: null });
    expect(renewOf({ ...on, auto_renew_price_cents: 3900, auto_renew_needs_confirm: true, next_renewal_at: null })).toMatchObject({ needsConfirm: true, priceCents: 3900, nextAt: null });
    const { auto_renew_price_cents: _p, ...noPrice } = off;
    expect(renewOf(noPrice)).toMatchObject({ on: false, priceCents: null });
    expect(renewOf({ auto_renew: false })).toEqual({ on: false, termDays: null, priceCents: null, needsConfirm: false, nextAt: null });
  });

  it('an API without the field, or a row that is not an object, has no switch', () => {
    for (const row of [{}, { auto_renew: 'true' }, { auto_renew: 1 }, null, [], 'on']) expect(renewOf(row)).toBeNull();
  });

  it('a malformed field makes the whole renewal unknown (never a switch on a guess)', () => {
    for (const bad of [
      { auto_renew_term_days: 0 }, { auto_renew_term_days: 1.5 }, { auto_renew_term_days: '30' }, { auto_renew_term_days: 4000 },
      { auto_renew_price_cents: -1 }, { auto_renew_price_cents: 35.5 }, { auto_renew_price_cents: '3500' },
      { auto_renew_needs_confirm: 'false' }, { auto_renew_needs_confirm: null },
      { next_renewal_at: 'soon' }, { next_renewal_at: 12 },
    ]) expect(renewOf({ ...on, ...bad }), JSON.stringify(bad)).toBeNull();
  });

  it('contradictions are unknown: off with an attempt or a price to accept, a price to accept with an attempt', () => {
    expect(renewOf({ ...off, next_renewal_at: on.next_renewal_at })).toBeNull();
    expect(renewOf({ ...off, auto_renew_needs_confirm: true })).toBeNull();
    expect(renewOf({ ...on, auto_renew_needs_confirm: true })).toBeNull();
  });
});

describe('the switch’s answer and its proof', () => {
  it('names its rental and its renewal, or nothing', () => {
    expect(renewAnswerOf({ statusCode: 200, data: { id: ID, ...on } })).toEqual({ id: ID, renew: renewOf(on) });
    expect(renewAnswerOf({ data: { id: 'n12', ...on } })).toBeNull();
    expect(renewAnswerOf({ data: { id: ID } })).toBeNull();
    expect(renewAnswerOf(null)).toBeNull();
  });

  it('only a read of that rental with the value sent proves a held send', () => {
    const read = (r: unknown) => [[[{ id: ID, renew: renewOf(r) }]]];
    expect(renewProves({ id: ID, auto_renew: true }, read(on))).toBe('applied');
    expect(renewProves({ id: ID, auto_renew: true }, read(off))).toBeUndefined();
    expect(renewProves({ id: ID, auto_renew: false }, read(off))).toBe('applied');
    expect(renewProves({ id: ID, auto_renew: true }, read({}))).toBeUndefined();
    expect(renewProves({ id: 'other', auto_renew: true }, read(on))).toBeUndefined();
    expect(renewProves({ id: ID, auto_renew: 'true' }, read(on))).toBeUndefined();
    expect(renewProves({ id: ID, auto_renew: true }, [])).toBeUndefined();
  });

  it('the request limiter’s codes', () => {
    expect(renewRateLimited('RATE_LIMIT_EXCEEDED')).toBe(true);
    expect(renewRateLimited('RATE_LIMITED')).toBe(true);
    expect(renewRateLimited('RENTAL_NOT_RENEWABLE')).toBe(false);
    expect(renewRateLimited(undefined)).toBe(false);
  });
});
