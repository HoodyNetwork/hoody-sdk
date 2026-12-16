// Vitest: a registration or renewal with no answer past its few minutes says so, by where the order stands.
import { describe, expect, it } from 'vitest';
import { CONFIRMING_AFTER_MS, confirmingAt, openOrderStage, stillConfirming } from './logic';
import strings from './strings.en.json';

describe('an order with no answer yet', () => {
  const placed = '2026-12-14T09:07:17.000Z';
  const at = Date.parse(placed);

  it('reads as a few minutes at first', () => {
    expect(stillConfirming(placed, at)).toBe(false);
    expect(stillConfirming(placed, at + CONFIRMING_AFTER_MS - 1)).toBe(false);
  });

  it('reads as taking longer once its few minutes are over', () => {
    expect(confirmingAt(placed)).toBe(at + CONFIRMING_AFTER_MS);
    expect(stillConfirming(placed, at + CONFIRMING_AFTER_MS)).toBe(true);
    expect(stillConfirming(placed, at + 2 * 60 * 60_000)).toBe(true);
  });

  it('never says so without a time it was placed', () => {
    for (const since of [null, undefined, 'not a time']) {
      expect(stillConfirming(since, at)).toBe(false);
      expect(confirmingAt(since)).toBeNull();
    }
  });

  // Only `accepted` (the registry's acceptance recorded) may say "with the registry": `submitted` is recorded before the
  // send goes out, and an outcome being confirmed (`lost`) can be an order held before sending, so neither proves the
  // order reached the registry; they take the "longer than usual" words like `queued`.
  it('knows where the order stands: queued, being sent, accepted by the registry, or an outcome being confirmed', () => {
    expect(openOrderStage({ status: 'queued', outcomePending: false })).toBe('queued');
    expect(openOrderStage({ status: 'submitted', outcomePending: false })).toBe('sent');
    expect(openOrderStage({ status: 'waiting_registry', outcomePending: false })).toBe('accepted');
    expect(openOrderStage({ status: 'submitted', outcomePending: true })).toBe('lost');
    expect(openOrderStage({ status: 'waiting_registry', outcomePending: true })).toBe('lost');
    expect(openOrderStage({ status: 'queued', outcomePending: true })).toBe('lost');
  });

  it('the band of an outcome being confirmed, at any age, never names the registry', () => {
    expect(strings['order.band.confirming']).not.toContain('registry');
    expect(strings['order.band.confirming']).toContain('nothing is refunded until we know');
  });

  it('tells the person the payment is refunded (never where it goes), and never "a few minutes"', () => {
    for (const key of [
      'domain.pendingBandConfirming', 'order.band.registeringConfirming', 'order.band.renewingConfirming', 'order.band.registeringSlow', 'order.band.renewingSlow',
    ] as const) {
      expect(strings[key]).toContain('{{name}}');
      expect(strings[key]).toContain('your payment is refunded');
      expect(strings[key]).not.toContain('wallet');
      expect(strings[key]).not.toContain('few minutes');
    }
  });

  it('a failed order whose refund amount is not shown says it was refunded, never where it went', () => {
    for (const key of ['order.band.registryRefusedNoAmount', 'order.band.refusedNoAmount', 'order.band.renewRefusedNoAmount', 'order.band.otherRefusedNoAmount'] as const) {
      expect(strings[key]).toContain('Your payment was refunded');
      expect(strings[key]).not.toContain('wallet');
    }
  });

  it('an order not sent yet, or one whose outcome is being confirmed, or a domain whose order may not be sent, never claims the registry is confirming it', () => {
    for (const key of ['domain.pendingBandConfirming', 'order.band.registeringSlow', 'order.band.renewingSlow'] as const) {
      expect(strings[key]).not.toContain('registry');
      expect(strings[key]).toContain('taking longer than usual');
    }
  });
});
