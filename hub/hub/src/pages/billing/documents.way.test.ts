import { describe, expect, it } from 'vitest';
import { payOf, wayOf } from './documents/way';

const id = 'a1b2c3d4e5f60718293a4b01';
const about = (type: 'rental' | 'reservation' | 'subscription' | 'domain' | 'image') => ({ type, id, name: null });

describe('where a document leads', () => {
  it('a plan and a rental open their own row in the Wallet, a reservation the reservations', () => {
    expect(wayOf(about('subscription'))).toBe(`/billing?view=wallet&server=${id}`);
    expect(wayOf(about('rental'))).toBe(`/billing?view=wallet&server=rental-${id}`);
    expect(wayOf(about('reservation'))).toBe('/billing?view=servers&tab=reservations');
  });
  it('a domain, an image and an older document have no such page', () => {
    for (const x of [about('domain'), about('image'), null]) expect(wayOf(x)).toBeNull();
  });
  it('only an open invoice of a plan leads to a payment', () => {
    expect(payOf({ status: 'sent', belongsTo: about('subscription') })).toContain(`sub=${id}`);
    expect(payOf({ status: 'paid', belongsTo: about('subscription') })).toBeNull();
    expect(payOf({ status: 'sent', belongsTo: about('domain') })).toBeNull();
    expect(payOf({ status: 'draft', belongsTo: null })).toBeNull();
  });
});
