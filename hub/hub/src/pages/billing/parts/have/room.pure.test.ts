import { describe, expect, it } from 'vitest';
import type { PlanRow, ServerRow } from '../../inventory';
import type { RawPlan, RawSub } from '../../types';
import { aiGone, lackOf, machinesOf, namesThatFit, needsYou, type Computer, type Facts } from './room.pure';

const A = 'a'.repeat(24), B = 'b'.repeat(24);
const row = (o: Record<string, unknown>): ServerRow =>
  ({ id: 'sub-a', kind: 'plan', host: 'Swift Otter', title: 'Plus', serverId: A, tone: 'ok', chip: { k: 'subs.chipActive' }, dates: null, pay: null, short: 0, upgrade: 'ok', termMonths: 1, ...o }) as unknown as ServerRow;
const plan = (id: string, cents: number, computers: number): RawPlan =>
  ({ id, family_id: `fam-${id}`, price_cents_per_month: cents, hold_days: 7, sort_order: cents, ai_tier: id, max_proxy_aliases: computers, max_bot_urls: computers, resources: { cpu_cores: computers, ram_gb: computers, disk_limit_gb: computers, max_computers: computers } }) as unknown as RawPlan;
const sub = (id: string, p: RawPlan, o: Record<string, unknown> = {}): RawSub => ({ id, state: 'active', paid_through: '2099-01-01T00:00:00Z', plan_id: p.id, plan: p, ...o }) as unknown as RawSub;
const running = { active_operation_id: 'op-1' };
const on = (serverId: string, n: number): Computer[] => Array.from({ length: n }, (_, i) => ({ id: `${serverId}-${i}`, name: `c${i}`, serverId }));
const small = plan('plus', 1000, 2), large = plan('pro', 2500, 5);
const of = (o: Partial<Facts>) => machinesOf({ rows: [row({})], subs: [sub('sub-a', small)], plans: [small, large], computers: on(A, 1), free: null, rentals: {}, ...o });

describe('one\'s servers as machines with room', () => {
  it('says how many more fit, and the next step is one more computer', () => {
    expect(of({})[0]).toMatchObject({ used: 1, max: 2, room: 1, next: { k: 'computer' } });
  });

  it('on its first unpaid day a server asks for missing funds, then for auto-renew, and never for a payment by hand', () => {
    const late = (o: Record<string, unknown>) => of({ rows: [row({ id: 'sub-b', host: 'Calm Falcon', serverId: B }), row({ stopSoon: true, tone: 'warn', ...o })], ai: { [A]: 100 } });
    expect(late({ renewOn: false })[0]).toMatchObject({ row: { host: 'Swift Otter' }, next: { k: 'renew' }, room: null });
    for (const renewOn of [true, false]) expect(late({ renewOn, short: 250 })[0]).toMatchObject({ row: { host: 'Swift Otter' }, next: { k: 'funds', short: 250 } });
    const paying = late({ renewOn: true })[0]!;
    expect([paying.next, needsYou(paying), aiGone(paying)]).toEqual([null, false, false]);
  });

  it('names as many computers as one hover holds, never half a name', () => {
    expect(namesThatFit(['atlas', 'granite'])).toEqual(['atlas', 'granite']);
    expect(namesThatFit(Array.from({ length: 12 }, (_, i) => `c${i}`))).toHaveLength(8);
    expect(namesThatFit(Array.from({ length: 4 }, () => 'x'.repeat(50)))).toHaveLength(2);
    expect(namesThatFit(['x'.repeat(128)])).toEqual([]);
  });

  it('of two the wallet does not cover, the one that falls due first stands first', () => {
    const later = row({ renewOn: true, short: 5200, paidThrough: '2027-01-29T00:00:00Z' });
    const sooner = row({ id: 'sub-b', host: 'Calm Falcon', serverId: B, renewOn: true, short: 1650, paidThrough: '2027-01-19T00:00:00Z' });
    expect(of({ rows: [later, sooner] }).map((m) => m.row.host)).toEqual(['Calm Falcon', 'Swift Otter']);
  });

  it('a rental that ends in five weeks stands before those that end in ten years', () => {
    const rental = (id: string, host: string, paidThrough: string) => row({ id: `rental-${id}`, kind: 'metal', rentalId: id, host, dates: { k: 'servers.ends' }, paidThrough });
    const rows = [rental('r1', 'Far One', '2036-12-19T00:00:00Z'), rental('r2', 'Far Two', '2036-12-19T00:00:00Z'), rental('r3', 'Near', '2027-02-05T00:00:00Z')];
    expect(of({ now: Date.parse('2026-12-29T12:00:00Z'), rows }).map((m) => m.row.host)).toEqual(['Near', 'Far One', 'Far Two']);
  });

  it('a server deleted tomorrow stands before a rental with a new price to accept in seven weeks, whatever the order they come in', () => {
    const held = row({ id: 'sub-b', host: 'Held', serverId: B, pay: 'pay', tone: 'danger', chip: { k: 'subs.chipOnHold' }, paidThrough: '2026-12-23T00:00:00Z', deleteAt: '2026-12-30T00:00:00Z' });
    const accept = row({ id: 'rental-r1', kind: 'metal', rentalId: 'r1', host: 'Accept', tone: 'warn', dates: { k: 'servers.ends' }, renew: { on: true, needsConfirm: true, priceCents: 3900 }, paidThrough: '2027-02-17T00:00:00Z' });
    const now = Date.parse('2026-12-29T12:00:00Z');
    for (const rows of [[accept, held], [held, accept]]) expect(of({ now, rows }).map((m) => m.row.host)).toEqual(['Held', 'Accept']);
  });

  it('what is short stands by its day, also with a server between them that starts again', () => {
    const later = row({ id: 'sub-l', host: 'Later', renewOn: true, short: 5200, paidThrough: '2027-01-29T00:00:00Z' });
    const starts = row({ id: 'sub-s', host: 'Starts', serverId: B, chip: { k: 'subs.chipResuming' }, tone: 'busy', paidThrough: '2027-02-10T00:00:00Z' });
    const sooner = row({ id: 'sub-o', host: 'Sooner', renewOn: true, short: 1650, paidThrough: '2027-01-19T00:00:00Z' });
    for (const rows of [[later, starts, sooner], [starts, sooner, later], [sooner, later, starts]]) expect(of({ rows }).map((m) => m.row.host)).toEqual(['Sooner', 'Later', 'Starts']);
  });

  it('the sum for all renewals leaves out one that falls due after the days the wallet is counted for', () => {
    const now = Date.parse('2026-12-29T12:00:00Z');
    const near = row({ renewOn: true, short: 650, paidThrough: '2027-01-19T00:00:00Z' });
    const far = row({ id: 'sub-b', host: 'Calm Falcon', serverId: B, renewOn: true, short: 20750, paidThrough: '2027-04-01T00:00:00Z' });
    expect(lackOf(of({ now, rows: [near, far] }))).toMatchObject({ short: 650, least: false, last: { row: { host: 'Swift Otter' } } });
    // A rental is paid a day before its time ends: that day counts, as on Wallet & usage, not the end after it.
    const metal = row({ id: 'rental-r1', kind: 'metal', serverId: B, rentalId: 'r1', short: 900, dates: { k: 'servers.renewsOn' }, paidThrough: '2027-02-28T00:00:00Z', renew: { on: true, nextAt: '2027-02-27T00:00:00Z' } });
    expect(of({ now, rows: [metal], rentals: { r1: B } })[0]!.far).toBeUndefined();
    // Alone, its own shortage is the least that is missing: what is paid before it is not in it.
    expect(lackOf(of({ now, rows: [far] }))).toMatchObject({ short: 20750, least: true });
  });

  it('a rental whose new price waits asks to accept it, not to extend it; on hold it is extended', () => {
    const now = Date.parse('2026-12-29T12:00:00Z');
    const rental = (o: Record<string, unknown>) => of({ now, rentals: { r1: B }, computers: on(B, 1),
      rows: [row({ id: 'rental-r1', kind: 'metal', rentalId: 'r1', tone: 'warn', dates: { k: 'servers.ends' }, paidThrough: '2027-01-16T00:00:00Z', renew: { on: true, needsConfirm: true }, ...o })] })[0]!;
    expect([rental({}).next, needsYou(rental({}))]).toEqual([{ k: 'accept' }, true]);
    expect(rental({ chip: { k: 'subs.chipOnHold' } }).next).toEqual({ k: 'extend', rental: 'r1' });
    expect(rental({ dates: { k: 'servers.ended' } }).next).toEqual({ k: 'extend', rental: 'r1' });
  });

  it('a free server on hold stands with those that need the person', () => {
    const free = row({ id: 'server-x', kind: 'free', host: 'Quiet Wren', tone: 'warn', chip: { k: 'subs.chipOnHold' } });
    const out = of({ rows: [row({}), free] });
    expect(out.map((m) => m.row.host)).toEqual(['Quiet Wren', 'Swift Otter']);
    expect(needsYou(out[0]!)).toBe(true);
  });

  it('says nothing about room while the computers are not all read', () => {
    expect(of({ computers: undefined })[0]).toMatchObject({ used: undefined, room: null, next: null });
  });

  it('a server that waits for its payment has one step, to pay, and comes first', () => {
    const rows = [row({}), row({ id: 'sub-b', host: 'Bright Lynx', serverId: B, pay: 'pay' })];
    const out = of({ rows, subs: [sub('sub-a', small), sub('sub-b', large)] });
    expect(out.map((m) => m.row.host)).toEqual(['Bright Lynx', 'Swift Otter']);
    expect(out[0]).toMatchObject({ next: { k: 'pay' }, room: null });
  });

  it('a full server that cannot be made larger points to the one with room', () => {
    const rows = [row({}), row({ id: 'sub-b', host: 'Calm Falcon', serverId: B })];
    const out = of({ rows, subs: [sub('sub-a', small, running), sub('sub-b', large)], computers: on(A, 2) });
    expect(out[0]).toMatchObject({ room: 0, next: { k: 'elsewhere', server: 'Calm Falcon', serverId: B } });
  });

  it('with no other server and no larger plan, the step is another server', () => {
    expect(of({ subs: [sub('sub-a', small, running)], computers: on(A, 2) })[0]?.next).toEqual({ k: 'another' });
  });

  it('a whole machine has no fixed number and never counts as full', () => {
    const out = of({ rows: [row({ id: 'server-x', kind: 'metal', rentalId: 'r1' })], rentals: { r1: B }, computers: on(B, 40) });
    expect(out[0]).toMatchObject({ used: 40, max: null, room: null, next: { k: 'computer' } });
  });

  it('a rental that ends by itself is extended first once its end is near; one that renews, or ends later, is not', () => {
    const now = Date.parse('2026-12-29T12:00:00Z');
    const rental = (paidThrough: string, k = 'servers.ends') =>
      of({ now, rows: [row({ id: 'rental-r1', kind: 'metal', rentalId: 'r1', tone: 'neutral', dates: { k }, paidThrough })], rentals: { r1: B }, computers: on(B, 1) })[0]!;
    expect(rental('2027-01-01T12:00:00Z').next).toEqual({ k: 'extend', rental: 'r1' });
    expect(rental('2027-03-01T12:00:00Z').next).toEqual({ k: 'computer' });
    expect(rental('2027-01-01T12:00:00Z', 'servers.renewsOn').next).toEqual({ k: 'computer' });
  });

  it('carries the used part of its Hoody AI', () => {
    expect(of({ ai: { [A]: 60 } })[0]?.ai).toBe(60);
    expect(of({})[0]?.ai).toBeNull();
  });

  it('with its Hoody AI used up the step is a larger plan, also while there is room', () => {
    const m = of({ ai: { [A]: 100 } })[0]!;
    expect(m).toMatchObject({ room: 1, next: { k: 'larger', plan: 'pro' } });
    expect(aiGone(m)).toBe(true);
  });

  it('names the cheapest plan it can move up to, also while there is room', () => {
    const huge = plan('max', 5000, 9);
    const pro = { ...large, text: { title: 'Pro' } };
    expect(of({ plans: [huge, small, pro] })[0]).toMatchObject({ up: { k: 'to', plan: 'pro', name: 'Pro', cents: 2500, months: 1 }, next: { k: 'computer' } });
  });

  it('keeps the billing term of the server: a yearly one is upgraded at the yearly price', () => {
    const yearly = { ...large, terms: [{ termMonths: 1, chargeCents: 2500 }, { termMonths: 12, chargeCents: 25000 }] } as unknown as RawPlan;
    const up = (o: Partial<PlanRow>) => of({ plans: [small, yearly], rows: [row(o)] })[0]?.up;
    expect(up({ termMonths: 12 })).toMatchObject({ k: 'to', cents: 25000, months: 12 });
    // Its next renewal is already set to monthly.
    expect(up({ termMonths: 12, nextTermMonths: 1 })).toMatchObject({ k: 'to', cents: 2500, months: 1 });
  });

  it('says no price where the plan does not sell the term, or a sale decides it', () => {
    expect(of({ rows: [row({ termMonths: 12 })] })[0]?.up).toMatchObject({ k: 'to', cents: null });
    const reduced = { ...large, sale: { listCentsPerMonth: 4000 } } as unknown as RawPlan;
    expect(of({ plans: [small, reduced] })[0]?.up).toMatchObject({ k: 'to', cents: null });
    expect(of({ subs: [sub('sub-a', { ...small, price_cents_per_month: 700 })] })[0]?.up).toMatchObject({ k: 'to', cents: null });
  });

  it('says why there is no upgrade, as the API refuses it', () => {
    const why = (o: Partial<Facts>) => of(o)[0]?.up;
    expect(why({ rows: [row({ pay: 'pay' })], subs: [sub('sub-a', small, { state: 'held' })] })).toEqual({ k: 'no', why: 'hold' });
    expect(why({ subs: [sub('sub-a', small, running)] })).toEqual({ k: 'no', why: 'busy' });
    expect(why({ subs: [sub('sub-a', small, { paid_through: '2020-01-01T00:00:00Z' })] })).toEqual({ k: 'no', why: 'ended' });
    expect(why({ rows: [row({ tone: 'busy' })], subs: [sub('sub-a', small, { state: 'provisioning' })] })).toEqual({ k: 'no', why: 'setting' });
    expect(why({ rows: [row({ tone: 'busy', chip: { k: 'subs.chipResuming' } })], subs: [sub('sub-a', small, { state: 'held', ...running })] })).toEqual({ k: 'no', why: 'busy' });
    expect(why({ subs: [sub('sub-a', large)] })).toEqual({ k: 'no', why: 'top' });
    expect(why({ rows: [row({ id: 'server-x', kind: 'metal' })] })).toEqual({ k: 'no', why: 'metal' });
    expect(why({ rows: [row({ id: 'server-x', kind: 'free' })] })).toEqual({ k: 'no', why: 'free' });
    // Not read: neither an upgrade nor a reason is made up.
    expect(why({ plans: [] })).toBeNull();
    expect(why({ subs: [{ ...sub('sub-a', small), plan: undefined } as unknown as RawSub] })).toBeNull();
  });

  it('on the largest plan it keeps the step to one more computer', () => {
    const m = of({ subs: [sub('sub-a', large)], ai: { [A]: 100 } })[0]!;
    expect(m.next).toEqual({ k: 'computer' });
    expect(aiGone(m)).toBe(true);
  });

  it('a server on hold says that, not its Hoody AI', () => {
    expect(aiGone(of({ rows: [row({ pay: 'pay' })], ai: { [A]: 100 } })[0]!)).toBe(false);
  });
});
