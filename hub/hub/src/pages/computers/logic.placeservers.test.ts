// Where a computer may be placed: the servers list plus each live paid subscription's server (placeServers), and the
// ids read by their own read for size and room (paidPlaceIds). The read's select keeps only an answer about that id.
import { describe, expect, it } from 'vitest';
import { computersTable } from './data';
import { copyRoom, copyWait, offered, paidPlaceIds, paidWaitIn, placeServers, serverFull, type PlaceFacts } from './logic';
import type { Server, Subscription } from './types';

const id = (c: string) => c.repeat(24);
const row = (c: string, o: Partial<Server> = {}): Server => ({ id: id(c), name: `s-${c}`, place: 'Oslo', cpu: 4, ram: 8, disk: 50, free: false, days: 9, status: 'active', cap: null, ...o });
const sub = (c: string, state: string, o: Partial<Subscription> = {}): Subscription => ({ id: `sub_${c}`, state, server_id: id(c), server_name: `p-${c}`, region: { country: 'DE', city: 'Frankfurt' }, ...o });

describe('placeServers', () => {
  it('an account with only a live paid plan: its server, as the subscription names it', () => {
    const out = placeServers([], [sub('a', 'active')]);
    expect(out).toEqual([{ id: id('a'), name: 'p-a', displayName: '', planTitle: '', place: 'Frankfurt', cc: 'DE', cpu: null, ram: null, disk: null, free: false, days: null, status: '', cap: null, kind: 'subserver' }]);
    // Unknown room is never full: the server is offered.
    expect(offered(out).map((x) => x.id)).toEqual([id('a')]);
  });

  it('fills size and room from the server\'s own read', () => {
    const facts = new Map<string, PlaceFacts>([[id('a'), { cpu: 2, ram: 4, disk: null, cap: { used: 12, max: 12 } }]]);
    const [p] = placeServers([], [sub('a', 'active')], facts);
    expect(p).toMatchObject({ cpu: 2, ram: 4, disk: null, cap: { used: 12, max: 12 } });
    expect(offered([p!])).toEqual([]);
  });

  it.each(['provisioning', 'held', 'past_due', 'wiping', 'change_stuck', 'terminated', 'host_wiped', 'delivery_failed', 'something_new', ''])('a plan %s offers nothing', (state) => {
    expect(offered(placeServers([], [sub('a', state)]))).toEqual([]);
    expect(paidPlaceIds([], [sub('a', state)])).toEqual([]);
  });

  it('a live plan with a change running, or whose paid period has ended, offers nothing (the API refuses it)', () => {
    const now = Date.parse('2026-12-03T10:00:00Z');
    expect(offered(placeServers([], [sub('a', 'active', { active_operation_id: 'op1' })], undefined, now))).toEqual([]);
    expect(offered(placeServers([], [sub('a', 'active', { paid_through: '2026-12-02T10:00:00Z' })], undefined, now))).toEqual([]);
    expect(paidPlaceIds([], [sub('a', 'active', { paid_through: '2026-12-02T10:00:00Z' })], now)).toEqual([]);
    expect(placeServers([], [sub('a', 'active', { paid_through: '2027-01-03T10:00:00Z', active_operation_id: null })], undefined, now).map((x) => x.id)).toEqual([id('a')]);
  });

  it('a live plan that names no server yet offers nothing', () => {
    expect(placeServers([], [sub('a', 'active', { server_id: null })])).toEqual([]);
    expect(offered(placeServers([], [sub('a', 'active', { server_name: null })]))).toEqual([]);
  });

  it('rented first, then paid, then free; a server in both lists is the list\'s row, once', () => {
    const list = [row('f', { free: true, kind: 'free' }), row('r', { kind: 'metal' }), row('b', { kind: 'subserver' })];
    const out = placeServers(list, [sub('a', 'active'), sub('b', 'active'), { ...sub('a', 'active'), id: 'sub_dup' }]);
    expect(out.map((x) => x.id)).toEqual([id('r'), id('b'), id('a'), id('f')]);
    expect(out[1]).toBe(list[2]);
    expect(paidPlaceIds(list, [sub('a', 'active'), sub('b', 'active'), { ...sub('a', 'active'), id: 'sub_dup' }])).toEqual([id('a')]);
  });

  it('subscriptions not read (or failed): the servers list alone, in its order', () => {
    const list = [row('f', { free: true }), row('r')];
    expect(placeServers(list, undefined)).toEqual(list);
    expect(paidPlaceIds(list, undefined)).toEqual([]);
  });
});

describe('placeFacts read', () => {
  const select = (raw: unknown, sid: string) => computersTable.reads!.placeFacts!.select!(raw, { id: sid } as never);
  it('reads the size and room of GET /servers/:id about that server', () => {
    const raw = { data: { id: id('a'), server: { id: id('a'), name: 'p-a', is_vm: true, computer_capacity: { used: 3, max: 12 }, specs: { cpu: { cores: 2 }, ram: { capacity_gb: 4 }, disks: null } } } };
    expect(select(raw, id('a'))).toEqual({ displayName: '', place: '', cpu: 2, ram: 4, disk: null, cap: { used: 3, max: 12 } });
  });
  it('an answer about another server is not this one\'s', () => {
    expect(select({ data: { id: id('b'), server: { id: id('b'), name: 'x' } } }, id('a'))).toBeNull();
  });
});

describe('a placed paid server that takes no computer now', () => {
  const now = Date.parse('2026-12-03T10:00:00Z');
  it.each([
    ['provisioning', {}, 'settingUp'],
    // The reason names the step Billing offers for the row: Pay now, Try again, or nothing to press.
    // A paid hold whose start did not finish (delete_at null, nothing running): Billing offers Try again.
    ['held', { delete_at: null }, 'held'],
    // A paid hold that is being started again: nothing to press in Billing, so it is a wait, never "Start it again".
    ['held', { delete_at: null, active_operation_id: 'op1' }, 'busy'],
    // An unpaid hold owes a payment (the API sets delete_at only then): Billing offers Pay now, not a restart.
    ['held', { delete_at: '2026-12-20T00:00:00Z' }, 'pastDue'],
    ['held', { delete_at: '2026-12-20T00:00:00Z', active_operation_id: 'op1' }, 'pastDue'],
    ['past_due', {}, 'pastDue'],
    // Payment due while its stop is still running: Billing takes no payment yet.
    ['past_due', { active_operation_id: 'op1' }, 'busy'],
    // A live plan whose paid period has just ended (it is renewed or stopped within minutes; Billing offers no payment):
    // its own wait, never "payment due" and never "being changed".
    ['active', { paid_through: '2026-12-01T00:00:00Z' }, 'ended'],
    ['active', { active_operation_id: 'op1' }, 'busy'],
    // A change that did not finish: its own wait (the team is checking it), never "a few minutes".
    ['change_stuck', {}, 'stuck'],
  ] as const)('%s %j: listed, never offered, its wait named', (state, o, wait) => {
    const out = placeServers([], [sub('a', state, o)], undefined, now);
    expect(out.map((x) => x.id)).toEqual([id('a')]);
    expect(offered(out)).toEqual([]);
    expect(paidWaitIn(out)).toBe(wait);
  });
  it.each(['terminated', 'host_wiped', 'delivery_failed'])('%s: not listed at all (no server to wait for)', (state) => {
    expect(placeServers([], [sub('a', state)], undefined, now)).toEqual([]);
  });
  it('wiping: listed as such, never offered, no wait named (the way to a new server stays), and a copy never rebuilds it', () => {
    const out = placeServers([], [sub('a', 'wiping')], undefined, now);
    expect(out.map((x) => x.status)).toEqual(['wiping']);
    expect(offered(out)).toEqual([]);
    expect(paidWaitIn(out)).toBeNull();
    expect(copyRoom(out, { server_id: id('a'), server_name: 'p-a', server: undefined } as never)).toEqual([]);
  });
  it('a copy of a computer whose row carries only the nested server id reads the same server', () => {
    const waits = placeServers([], [sub('a', 'held', { delete_at: null })], undefined, now);
    const nested = { server_id: undefined, server_name: undefined, server: { id: id('a'), name: 'p-a' } } as never;
    // Its wait is named (never "no room"), and it is not offered.
    expect(copyWait(waits, nested)).toBe('held');
    expect(copyRoom(waits, nested)).toEqual([]);
    // A live one is offered as its listed row.
    const live = placeServers([], [sub('a', 'active', { paid_through: '2027-01-03T10:00:00Z' })], undefined, now);
    expect(copyWait(live, nested)).toBeNull();
    expect(copyRoom(live, nested).map((x) => x.id)).toEqual([id('a')]);
  });
  it('a copy never re-offers it, and offers nothing before the servers are read', () => {
    const out = placeServers([], [sub('a', 'held')], undefined, now);
    const src = { server_id: id('a'), server_name: 'p-a', server: undefined } as never;
    expect(copyRoom(out, src)).toEqual([]);
    expect(copyRoom(undefined, src)).toEqual([]);
  });
});

describe('a plan just bought that names no server yet', () => {
  const fresh = sub('a', 'provisioning', { server_id: null, server_name: null } as unknown as Partial<Subscription>);
  it('is listed as a server being set up: never offered, never read by an id, and the pickers\' reason', () => {
    const out = placeServers([], [fresh]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: 'plan:sub_a', status: 'paid_setting_up', kind: 'subserver' });
    expect(offered(out)).toEqual([]);
    expect(paidWaitIn(out)).toBe('settingUp');
    expect(paidPlaceIds([], [fresh])).toEqual([]);
  });
  it('no computer, and no copy, takes its row for its own server', () => {
    const out = placeServers([], [fresh]);
    expect(copyRoom(out, { server_id: '', server_name: '', server: undefined } as never)).toEqual([]);
    expect(out.some((x) => x.id === '')).toBe(false);
  });
  it('any other state that names no server is not a server to wait for', () => {
    for (const state of ['active', 'held', 'past_due', 'terminated', 'delivery_failed']) expect(placeServers([], [{ ...fresh, state }])).toEqual([]);
  });
});

describe('serverFull', () => {
  it('max 0 is paused: no room', () => {
    expect(serverFull({ cap: { used: 0, max: 0 } })).toBe(true);
    expect(offered([row('a', { cap: { used: 0, max: 0 } })])).toEqual([]);
    expect(serverFull({ cap: { used: 1, max: 2 } })).toBe(false);
  });
});
