// Vitest: Extend rental's rules (extend-logic.ts). The price list is read as the API sends it and nothing else is a price;
// only a whole bare-metal machine of the account's, active or on hold, with a length that ends after today, offers an
// extension; the send names the length, the end shown and the price shown; a 2xx is a done extension only when it names
// this rental; a held send is proved only by an end that moved; every refusal has its words.
import { describe, expect, it } from 'vitest';
import { blockOf, choicesOf, endMoved, extendBody, extendDoneOf, extendedEnd, extendProves, refusalOf, rentalOf, rentalsOf, rereadsAfter, shortBy, tiersOf, type ExtendRental } from './extend-logic';

const ID = '7e0000000000000000000012';
const NOW = Date.parse('2026-11-28T12:00:00.000Z');
const row = (over: Record<string, unknown> = {}) => ({
  id: ID,
  rental_end: '2026-12-01T00:00:00.000Z',
  status: 'active',
  is_free_tier: false,
  renewal_pricing_frozen: { '30': 3500, '90': 9900 },
  server: { id: '5e0000000000000000000012', name: 'n12', city: 'Singapore', country: 'SG', is_vm: false },
  ...over,
});
const rental = (over: Record<string, unknown> = {}): ExtendRental => {
  const r = rentalOf(row(over));
  if (!r) throw new Error('no rental');
  return r;
};

describe('the price list', () => {
  it('keeps whole-day keys within the bound and whole cents, shortest first; anything else is no price', () => {
    expect(tiersOf({ '90': 9900, '30': 3500 })).toEqual([
      { days: 30, cents: 3500 },
      { days: 90, cents: 9900 },
    ]);
    expect(tiersOf({ '0': 1, '07': 1, '3651': 1, '1.5': 1, x: 1, '30': 35.5, '31': -1, '32': '3500', '60': 7000 })).toEqual([{ days: 60, cents: 7000 }]);
    expect(tiersOf(null)).toBeNull();
    expect(tiersOf([3500])).toBeNull();
  });
  it('a row without the field (a token that may not read billing) or with null offers no price', () => {
    const { renewal_pricing_frozen: _, ...bare } = row();
    expect(rentalOf(bare)?.tiers).toBeNull();
    expect(rental({ renewal_pricing_frozen: null }).tiers).toBeNull();
  });
});

describe('which rentals can be extended', () => {
  it('a 24-hex id and a readable end, or the row is left out; no list is a failed read', () => {
    expect(rentalOf(row({ id: 'n12' }))).toBeNull();
    expect(rentalOf(row({ rental_end: 'soon' }))).toBeNull();
    expect(rentalsOf({ data: [row(), row({ id: 'x' })] })).toHaveLength(1);
    expect(rentalsOf({ data: null })).toBeNull();
  });
  it('active or on hold, bare metal, priced, with a length that ends after now', () => {
    expect(blockOf(rental(), NOW)).toBeNull();
    expect(blockOf(rental({ status: 'hold', rental_end: '2026-11-26T00:00:00.000Z' }), NOW)).toBeNull();
    expect(blockOf(rental({ status: 'expired' }), NOW)).toBe('ended');
    expect(blockOf(rental({ status: 'terminated' }), NOW)).toBe('ended');
    expect(blockOf(rental({ status: 'released' }), NOW)).toBe('ended');
    expect(blockOf(rental({ is_free_tier: true }), NOW)).toBe('free');
    expect(blockOf(rental({ server: { id: 's', name: 'v', is_vm: true } }), NOW)).toBe('slice');
    expect(blockOf(rental({ server: { id: 's', name: 'v' } }), NOW)).toBe('slice');
    expect(blockOf(rental({ renewal_pricing_frozen: {} }), NOW)).toBe('noPrice');
    // On hold for long: a month from its old end is still in the past.
    expect(blockOf(rental({ status: 'hold', rental_end: '2026-09-01T00:00:00.000Z', renewal_pricing_frozen: { '30': 3500 } }), NOW)).toBe('noLength');
  });
  it('offers each length with its new end (whole UTC days on the current end), only those past now', () => {
    expect(extendedEnd(Date.parse('2026-12-01T00:00:00.000Z'), 30)).toBe(Date.parse('2026-12-31T00:00:00.000Z'));
    const held = rental({ status: 'hold', rental_end: '2026-10-01T00:00:00.000Z' });
    expect(choicesOf(held, NOW).map((c) => c.days)).toEqual([90]);
    expect(choicesOf(rental(), NOW).map((c) => [c.days, c.cents, new Date(c.newEndMs).toISOString()])).toEqual([
      [30, 3500, '2026-12-31T00:00:00.000Z'],
      [90, 9900, '2027-03-01T00:00:00.000Z'],
    ]);
  });
});

describe('the send and its answer', () => {
  it('sends the length, the end shown (as the API returned it) and the price shown as the ceiling', () => {
    expect(extendBody({ id: ID, days: 90, expected: '2026-12-01T00:00:00.000Z', max: 9900 })).toEqual({
      additional_days: 90,
      expected_rental_end: '2026-12-01T00:00:00.000Z',
      max_charge_cents: 9900,
    });
  });
  it('a 2xx is done only when it names this rental and a readable end; the charge reads in whole cents', () => {
    const ok = { data: { rental: { id: ID, rental_end: '2026-12-31T00:00:00.000Z' }, transaction: { amount: 35.1 } } };
    expect(extendDoneOf(ok, ID)).toEqual({ rentalEnd: '2026-12-31T00:00:00.000Z', chargedCents: 3510 });
    expect(extendDoneOf({ data: { rental: { id: ID, rental_end: '2026-12-31T00:00:00.000Z' } } }, ID)?.chargedCents).toBeNull();
    expect(extendDoneOf({ data: { rental: { id: '7e00000000000000000000ff', rental_end: '2026-12-31T00:00:00.000Z' } } }, ID)).toBeNull();
    expect(extendDoneOf({ data: { rental: { id: ID } } }, ID)).toBeNull();
    expect(extendDoneOf({ ok: true }, ID)).toBeNull();
  });
  it('a held send is proved only by a read where the rental ends elsewhere than the end it was sent with', () => {
    const sent = { id: ID, expected: '2026-12-01T00:00:00.000Z', days: 30 };
    expect(extendProves(sent, [[[rental({ rental_end: '2026-12-31T00:00:00.000Z' })]]])).toBe('applied');
    expect(extendProves(sent, [[[rental()]]])).toBeUndefined();
    // An earlier end is no extension: it proves nothing.
    expect(extendProves(sent, [[[rental({ rental_end: '2026-11-28T00:00:00.000Z' })]]])).toBeUndefined();
    expect(endMoved({ ...sent, max: 3500 }, rental({ rental_end: '2026-11-28T00:00:00.000Z' }))).toBe(false);
    expect(endMoved({ ...sent, max: 3500 }, rental({ rental_end: '2026-12-31T00:00:00.000Z' }))).toBe(true);
    expect(extendProves(sent, [[[]]])).toBeUndefined();
    expect(extendProves(sent, [[]])).toBeUndefined();
  });
  it('words every refusal, and reads the rental again where it changed', () => {
    expect(refusalOf('INSUFFICIENT_BALANCE')).toBe('short');
    expect(refusalOf('CHARGE_EXCEEDS_MAX')).toBe('priceChanged');
    expect(refusalOf('CHARGE_CONFIRMATION_REQUIRED')).toBe('priceChanged');
    expect(refusalOf('EXTENSION_ALREADY_APPLIED')).toBe('alreadyExtended');
    expect(refusalOf('SERVER_UNAVAILABLE')).toBe('serverGone');
    expect(refusalOf('INVALID_DURATION')).toBe('lengthGone');
    expect(refusalOf('NO_PRICING')).toBe('noPrice');
    expect(refusalOf('NOT_FOUND')).toBe('notFound');
    expect(refusalOf('SOMETHING_NEW')).toBe('other');
    expect(rereadsAfter('alreadyExtended')).toBe(true);
    expect(rereadsAfter('short')).toBe(false);
  });
  it('short by what the wallet lacks; nothing while the balance is not known (the API checks it)', () => {
    expect(shortBy(3500, 1200)).toBe(2300);
    expect(shortBy(3500, 5000)).toBe(0);
    expect(shortBy(3500, null)).toBe(0);
  });
});
