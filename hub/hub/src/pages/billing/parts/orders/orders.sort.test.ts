// Vitest: the orders of the window of orders. Usual: what is being set up on top, below it the newest first. A picked
// sorting goes both ways, numbers inside names count as numbers, and an order without that value stands last both ways.
import { describe, expect, it } from 'vitest';
import type { Reservation } from '../../servers/logic';
import { SORTS, sorted, usual } from './orders.sort';

const order = (id: string, x: Partial<Reservation>): Reservation => ({
  id, name: id, state: 'fulfilled', days: 30, paidCents: 100, cores: 8, ramGb: 64, diskGb: 1000, readyBy: 1, createdAt: 1, serverId: null, rentalId: null,
  quoted: { deliveryHours: null, setupMinutes: null, holdDays: null, rentalCents: null, setupFeeCents: null }, ...x,
});
const ids = (rows: readonly Reservation[]) => rows.map((r) => r.id);

describe('the orders of the window of orders', () => {
  it('usual: being set up on top, below it the newest first', () => {
    const rows = [order('old', { createdAt: 1 }), order('soon', { state: 'pending', createdAt: 2 }), order('new', { createdAt: 9, state: 'refunded' }), order('later', { state: 'pending', createdAt: 5 })];
    expect(ids(usual(rows))).toEqual(['later', 'soon', 'new', 'old']);
  });

  it('a name sorts by the number in it, both ways', () => {
    const rows = [order('Server 10', {}), order('Server 2', {}), order('Server 1', {})];
    expect(ids(sorted(rows, { id: 'name', desc: false }))).toEqual(['Server 1', 'Server 2', 'Server 10']);
    expect(ids(sorted(rows, { id: 'name', desc: true }))).toEqual(['Server 10', 'Server 2', 'Server 1']);
  });

  it('an order without the value stands last both ways', () => {
    const rows = [order('hidden', { paidCents: null }), order('a', { paidCents: 5 }), order('b', { paidCents: 7 })];
    expect(ids(sorted(rows, { id: 'paid', desc: false }))).toEqual(['a', 'b', 'hidden']);
    expect(ids(sorted(rows, { id: 'paid', desc: true }))).toEqual(['b', 'a', 'hidden']);
  });

  it('every sorting keeps every order', () => {
    const rows = [order('a', { cores: null, ramGb: null, diskGb: null, readyBy: null, days: null }), order('b', { cores: 16 }), order('c', {})];
    for (const id of SORTS) expect(ids(sorted(rows, { id, desc: false })).sort()).toEqual(['a', 'b', 'c']);
  });
});
