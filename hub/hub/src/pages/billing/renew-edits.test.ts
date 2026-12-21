// A switch send's own read-back never outlives a newer rentals read (a Refresh included), and the resend sentences name a
// kept reservation's auto-renew with its price.
import { describe, expect, it } from 'vitest';
import { makeT } from '@kit';
import type { RentalServer } from './inventory';
import { renewOf } from './renew-logic';
import { resendSentence } from './parts/Resend';
import { withRenewEdits } from './parts/SubscriptionsSection';
import strings from './strings.en.json';

const ID = '7e0000000000000000000018';
const server = (price: number): RentalServer => ({
  serverId: '6612aa0b0c0d0e0f10111218', name: 'Tokyo M', country: 'JP', place: 'Tokyo', kind: 'metal',
  rental: {
    id: ID, serverId: '6612aa0b0c0d0e0f10111218', name: 'Tokyo M', city: 'Tokyo', cc: 'JP', status: 'active',
    rentalEnd: '2026-12-20T12:00:00Z', endMs: Date.parse('2026-12-20T12:00:00Z'), free: false, metal: true, tiers: null,
    renew: renewOf({ auto_renew: false, auto_renew_term_days: 30, auto_renew_price_cents: price, auto_renew_needs_confirm: false, next_renewal_at: null }),
  },
});
const sent = renewOf({ auto_renew: false, auto_renew_term_days: 30, auto_renew_price_cents: 3500, auto_renew_needs_confirm: false, next_renewal_at: null })!;

describe('withRenewEdits', () => {
  it('the read-back shows only while it is newer than the rentals read shown', () => {
    const edits = { [ID]: { renew: { ...sent, on: false }, at: 2000 } };
    // The read shown landed before the send's answer: the answer wins.
    expect(withRenewEdits([server(5000)], edits, 1000)[0]!.rental!.renew).toEqual({ ...sent, on: false });
    // A read that landed after it (a Refresh): the API's newer price wins, never the old read-back.
    expect(withRenewEdits([server(5000)], edits, 3000)[0]!.rental!.renew?.priceCents).toBe(5000);
    expect(withRenewEdits([server(5000)], edits, 2000)[0]!.rental!.renew?.priceCents).toBe(5000);
  });
});

describe('resendSentence', () => {
  const t = makeT(strings);
  it('a kept reservation that asked for auto-renew says so, with its renewal price', () => {
    expect(resendSentence(t, { maxCents: 3900, renew: { maxCents: 3500 } })).toContain('charges up to $39.00 now and turns on auto-renew at $35.00.');
    expect(resendSentence(t, { maxCents: 3900, renew: { maxCents: null } })).toContain('charges up to $39.00 now and turns on auto-renew.');
    expect(resendSentence(t, { maxCents: 3900, renew: null })).not.toContain('auto-renew');
  });
});
