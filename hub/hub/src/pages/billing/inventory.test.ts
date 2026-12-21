import { describe, expect, it } from 'vitest';
import { attention, inventory, rentalServers } from './inventory';
import { aiUsage, spendOf } from './logic';
import type { RawSub, RawUsage } from './types';

const now = Date.parse('2026-12-17T12:00:00Z');
const end = '2026-12-19T12:00:00Z';
const metal = {
  id: '7e0000000000000000000018', server_id: '6612aa0b0c0d0e0f10111218', status: 'active',
  is_free_tier: false, rental_end: end, renewal_pricing_frozen: { '90': 9900, '30': 3500 },
  server: { id: '6612aa0b0c0d0e0f10111218', name: 'amber-hound-dee-sg', display_name: 'Swift Otter', is_vm: false },
};
const free = {
  is_free_tier: true, server: { id: '6612aa0b0c0d0e0f10111217', name: 'free-coral-macaw-ace-de-015', is_vm: true },
};
const plan: RawSub = {
  id: 'a1b2c3d4e5f60718293a4b01', state: 'active', server_id: '6612aa0b0c0d0e0f10111213',
  server_name: 'n12', auto_renew: true, paid_through: end,
  terms: {
    termMonths: 1, nextTermMonths: null, planTerms: [],
    renewal: {
      termMonths: 1, billedMonths: 1, freeMonths: 0, discountPercent: 0, listCents: 1000,
      chargeCents: 1000, savingsCents: 0, effectiveCentsPerMonth: 1000, fallsBackToMonthly: false,
    },
  },
};
const read = (data: unknown[], subs: RawSub[] = [], usage: RawUsage = { servers: [] }, balance: number | null = 1) =>
  inventory(subs, [], rentalServers({ data }).servers, usage, balance, now);

describe('the account server list', () => {
  it('distinguishes an empty account from a missing, malformed or truncated list', () => {
    expect(read([])).toMatchObject({ rows: [], usageIncomplete: false });
    expect(read([], [], {}).usageIncomplete).toBe(true);
    expect(read([], [], { servers: [], truncated: true }).usageIncomplete).toBe(true);
    for (const raw of [null, { data: [{}] }, { data: [], total: 1 }, { data: [{ ...metal, server_id: free.server.id }] }]) {
      expect(rentalServers(raw)).toMatchObject({ incomplete: true, servers: [] });
    }
  });

  it('keeps free servers without rental ids or payment fields and recognises free capacity', () => {
    expect(read([free]).rows).toMatchObject([{ kind: 'free', priceCents: 0, dates: null, rentalId: null }]);
    const capacity = { ...free.server, computer_capacity: { used: 1, max: 3 } };
    expect(rentalServers({ data: [{ server: capacity }] })).toMatchObject({ freeUsed: 1, free: { max: 3 }, servers: [{ kind: 'free' }] });
  });

  it('a free server on hold shows its hold, still costs nothing and goes first', () => {
    const rows = read([metal, { ...free, status: 'hold' }]).rows;
    const held = rows.find((r) => r.kind === 'free')!;
    expect(held).toMatchObject({ priceCents: 0, rentalId: null, chip: { k: 'subs.chipOnHold' }, tone: 'warn' });
    expect(attention(held)).toBe(0);
    expect(read([{ ...free, status: 'active' }]).rows[0]).toMatchObject({ chip: { k: 'plans.free' }, tone: 'neutral' });
  });

  it('a dedicated rental with no subscription offers a one-time extension at its own ceiling', () => {
    expect(read([metal])).toMatchObject({
      planRows: [],
      rows: [{ kind: 'metal', host: 'Swift Otter', rentalId: metal.id, paidThrough: end, dates: { k: 'servers.ends' },
        priceCents: 3500, price: { v: { count: 30 } }, short: 3499, chip: { k: 'servers.manual' } }],
    });
  });

  it('a dedicated rental with auto-renew: the switch’s state, the wallet date and the renewal price', () => {
    const next = '2026-12-18T12:00:00Z';
    const renew = { auto_renew: true, auto_renew_term_days: 30, auto_renew_price_cents: 3500, auto_renew_needs_confirm: false, next_renewal_at: next };
    expect(read([{ ...metal, ...renew }]).rows[0]).toMatchObject({
      kind: 'metal', chip: { k: 'subs.chipActive' }, tone: 'neutral', dates: { k: 'servers.renewsOn' },
      price: { k: 'servers.renewPrice', v: { count: 30 } }, priceCents: 3500, short: 3499, renew: { on: true, nextAt: next },
    });
    // Off: the row shows the term and price the API would renew for (its 90-day preview, never the shortest extension),
    // the end date stays, and the shortfall is measured against that price.
    expect(read([{ ...metal, ...renew, auto_renew: false, next_renewal_at: null, auto_renew_term_days: 90, auto_renew_price_cents: 9900 }]).rows[0]).toMatchObject({
      chip: { k: 'subs.chipActive' }, dates: { k: 'servers.ends' }, price: { k: 'servers.renewPrice', v: { count: 90, price: '$99.00' } },
      priceCents: 9900, short: 9899, renew: { on: false }, paused: false,
    });
    // On, its first wallet attempt passed (the API retries until the end): the end date, never a date in the past.
    const late = read([{ ...metal, ...renew, next_renewal_at: '2026-12-17T06:00:00Z' }]).rows[0]!;
    expect(late.dates).toEqual({ k: 'servers.renewsOn', v: { date: read([metal]).rows[0]!.dates!.v!.date } });
    // On, its term no longer priced (nothing scheduled, nothing to accept): paused, no price, nothing due.
    expect(read([{ ...metal, ...renew, auto_renew_price_cents: null, next_renewal_at: null }]).rows[0]).toMatchObject({
      paused: true, tone: 'warn', price: null, priceCents: null, short: 0, dates: { k: 'servers.ends' },
    });
    // A new price to accept: shown, the row goes first, and no shortfall is asked for until it is accepted.
    const confirm = read([{ ...metal, ...renew, auto_renew_price_cents: 3900, auto_renew_needs_confirm: true, next_renewal_at: null }]).rows[0]!;
    expect(confirm).toMatchObject({ tone: 'warn', dates: { k: 'servers.ends' }, price: { k: 'servers.renewPrice', v: { price: '$39.00' } }, short: 0 });
    expect(attention(confirm)).toBe(0);
    // On hold, the API reports auto-renew off with no price: an extension brings it back, so its price and shortfall stay.
    const held = read([{ ...metal, ...renew, status: 'hold', rental_end: '2026-11-01T00:00:00Z', auto_renew: false, auto_renew_price_cents: null, next_renewal_at: null }]).rows[0]!;
    expect(held).toMatchObject({ chip: { k: 'subs.chipOnHold' }, price: { k: 'servers.extension' }, priceCents: 9900, short: 9899 });
    // An API without the field: the manual row as before.
    expect(read([metal]).rows[0]).toMatchObject({ chip: { k: 'servers.manual' }, renew: null });
  });

  it('uses only lengths that bring a held rental current and preserves the date when no price is available', () => {
    const held = { ...metal, status: 'hold', rental_end: '2026-11-01T00:00:00Z' };
    expect(read([held]).rows[0]).toMatchObject({ priceCents: 9900, dates: { k: 'servers.ended' }, chip: { k: 'subs.chipOnHold' } });
    expect(read([{ ...metal, renewal_pricing_frozen: null }]).rows[0]).toMatchObject({ price: null, short: 0, paidThrough: end });
    expect(read([{ ...metal, server: { ...metal.server, computer_capacity: { used: 1, max: 3 } } }]).rows[0]).toMatchObject({ kind: 'metal' });
    expect(read([{ ...metal, server: { ...metal.server, is_vm: true } }]).rows[0]).toMatchObject({ rentalId: null });
  });

  it('keeps a refreshed subscription name while AI usage still holds the old spelling', () => {
    const sub = { ...plan, server_display_name: 'Denver Lab' };
    const usage = { servers: [{ server: { id: plan.server_id!, display_name: 'Bright Lynx' } }] };
    expect(read([], [sub], usage).planRows[0]?.host).toBe('Denver Lab');
    expect(aiUsage(usage, [sub], []).servers[0]?.name).toBe('Denver Lab');
  });

  it('joins identical ids across all three sources and never joins two servers by name', () => {
    const slice = { server: { id: plan.server_id, name: plan.server_name, display_name: 'Bright Lynx', is_vm: true } };
    const usage = { servers: [free, metal, slice] };
    const { rows } = read([free, metal, slice], [{ ...plan, server_name: metal.server.name }], usage);
    expect(rows.map((r) => r.kind)).toEqual(['plan', 'free', 'metal']);
    expect(rows.sort((a, b) => attention(a) - attention(b)).at(-1)?.kind).toBe('free');
    expect(read([], [{ ...plan, server_name: undefined }], usage).planRows[0]).toMatchObject({ host: 'Bright Lynx', unnamed: false, id: plan.id });
    expect(read([], [], usage).rows).toMatchObject([{}, { kind: 'unpriced', host: 'Swift Otter', rentalId: null }, {}]);
  });

  it('shows due, stopped and unknown settings separately and uses only spendable credit', () => {
    const balance = spendOf({ general: '0.01', referral: '3.00' }).spendableCents;
    expect(read([], [plan], undefined, balance).rows[0]).toMatchObject({ renewOn: true, short: 699, dates: { k: 'subs.renewsTerm' } });
    expect(read([], [{ ...plan, auto_renew: false }]).rows[0]).toMatchObject({ renewable: true, renewOn: false, short: 999, dates: { k: 'subs.stopsTerm' } });
    expect(read([], [{ ...plan, auto_renew: undefined }]).rows[0]).toMatchObject({ renewable: false, unknownSetting: true, dates: { k: 'subs.paidUntil' } });
    expect(read([], [plan], undefined, null).rows[0]?.short).toBe(0);
  });

  it('keeps a failed payment ahead of the next end date and never offers an automatic retry', () => {
    const rows = read([metal], [{ ...plan, state: 'held', delete_at: end }]).rows;
    expect(rows[0]).toMatchObject({ renewable: false, pay: 'pay', dates: { k: 'subs.unpaidSince' } });
    expect(attention(rows[0]!)).toBeLessThan(attention(rows[1]!));
  });

  it('puts an ended plan after a dedicated rental that still needs extending', () => {
    const ended = { ...plan, state: 'terminated', auto_renew: false, paid_through: '2026-09-01T00:00:00Z' };
    const rows = read([metal], [ended]).rows.sort((a, b) => attention(a) - attention(b));
    expect(rows.map((r) => r.kind)).toEqual(['metal', 'plan']);
  });
});
