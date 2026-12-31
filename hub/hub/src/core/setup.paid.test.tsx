// setup.paid.test.tsx: the account's paid servers take precedence over the free-server claim in the setup state. A live
// paid server (a plan paidPlaceable takes a computer on, or a live rental) is 'empty' (Get a computer); a plan being set
// up is 'paidSetup'; a paid read that does not answer leaves a free-server reason unknown (never shown to an account
// that may be paying), and the billing-led and empty states as the other reads say.
import { afterEach, describe, expect, it } from 'vitest';
import { commerceRoutes } from './commerce';
import { accountServersRoute, liveRental, paidPlaceable, paidSettingUp, paidSetupPoll, paidSetupPollMs, readSetupState, resetSetup, serversRoute, setupFixtures } from './setup';
import { fixtureTransport, installTransport, reply } from './transport';
import { boot, calls, onFetch, R1, type Call, type Reply } from './test/env';

afterEach(() => { resetSetup(); });

const isList = (c: Call) => c.url.includes('/computers?');
const isGate = (c: Call) => c.url.endsWith('/users/me/free-tier-status?eligibility=full');
const isSubs = (c: Call) => c.url.includes('/subserver-subscriptions');
const isRentals = (c: Call) => c.url.endsWith('/rentals');
const empty = { status: 200, body: { data: { computers: [] } } };
const waiting = { status: 200, body: { data: { gate_enabled: true, claim_blocked_reason: 'pool_empty', free_server_waiting: true } } };
const checkWaiting = { status: 200, body: { data: { gate_enabled: true, claim_blocked_reason: 'check_waiting', free_server_waiting: false, claim_check: { state: 'not_invited' } } } };
const subs = (...rows: unknown[]): Reply => ({ status: 200, body: { data: rows, total: rows.length, limit: 200, offset: 0 } });
const rentals = (...rows: unknown[]): Reply => ({ status: 200, body: { data: rows } });
const live = { id: 's1', state: 'active', server_id: 'a'.repeat(24), server_name: 'p-a', paid_through: '2099-01-01T00:00:00.000Z', active_operation_id: null };
const settingUp = { ...live, state: 'provisioning', server_id: null, server_name: null };
const rental = { id: 'b'.repeat(24), status: 'active', is_free_tier: false, server_id: 'c'.repeat(24) };
const failed: Reply = { status: 500, body: {} };
function answers(sub: Reply, rent: Reply = rentals(), gate: Reply = waiting, list: Reply = empty) {
  onFetch((c) => (isList(c) ? list : isGate(c) ? gate : isSubs(c) ? sub : isRentals(c) ? rent : { status: 404, body: {} }));
}
const gone = { status: 200, body: { data: { computers: [{ server_expired: true }] } } };

describe('readSetupState with a paid plan', () => {
  it('a live plan: empty (Get a computer), never the free-server wait', async () => {
    boot({ realm: 'all' });
    answers(subs(live));
    expect(await readSetupState()).toEqual({ kind: 'empty', freeSetup: false });
  });
  it.each([
    ['being set up', { ...live, state: 'provisioning' }],
    ['being set up, no server named yet', settingUp],
  ])('a plan %s: paidSetup, never the free-server wait', async (_n, row) => {
    boot({ realm: 'all' });
    answers(subs(row));
    expect(await readSetupState()).toEqual({ kind: 'paidSetup' });
  });
  it('a plan being set up on the free-server check\'s list (the reported case): paidSetup, never checkWaiting', async () => {
    boot({ realm: 'all' });
    answers(subs(settingUp), rentals(), checkWaiting);
    expect(await readSetupState()).toEqual({ kind: 'paidSetup' });
  });
  it('a plan being set up while the account owns its free server: empty (Get a computer on it), never "being set up"', async () => {
    boot({ realm: 'all' });
    answers(subs(settingUp), rentals(), { status: 200, body: { data: { claim_blocked_reason: 'already_claimed' } } });
    expect(await readSetupState()).toEqual({ kind: 'empty', freeSetup: false, claimed: true });
  });
  it('a plan being set up, in a realm while the account has computers elsewhere: empty with the import offer', async () => {
    boot({ realm: R1 });
    // Setup's own read (expired and deleting rows) holds none; the account-wide read shows a computer.
    onFetch((c) => (isList(c) ? (c.url.includes('include_expired') ? empty : { status: 200, body: { data: { computers: [{}] } } }) : isGate(c) ? checkWaiting : isSubs(c) ? subs(settingUp) : isRentals(c) ? rentals() : { status: 404, body: {} }));
    expect(await readSetupState()).toEqual({ kind: 'empty', freeSetup: false, accountComputers: true });
  });
  it('a plan being set up, in a realm while the account has no computer anywhere: paidSetup', async () => {
    boot({ realm: R1 });
    answers(subs(settingUp), rentals(), checkWaiting);
    // The account-wide emptiness rides along, so a named realm's empty page shows the setup guidance.
    expect(await readSetupState()).toEqual({ kind: 'paidSetup', accountComputers: false });
  });
  it('a live plan beside one being set up: empty (the live one takes a computer now)', async () => {
    boot({ realm: 'all' });
    answers(subs(settingUp, live));
    expect(await readSetupState()).toEqual({ kind: 'empty', freeSetup: false });
  });
  it.each([
    ['held', { ...live, state: 'held' }],
    ['past due', { ...live, state: 'past_due' }],
    ['a change running', { ...live, active_operation_id: 'op1' }],
    ['paid period ended', { ...live, paid_through: '2000-01-01T00:00:00.000Z' }],
    ['no server named, live', { ...live, server_id: null }],
    ['a server with no name', { ...live, server_name: '' }],
    ['never delivered', { ...live, state: 'delivery_failed', server_id: null }],
    ['closed', { ...live, state: 'terminated' }],
  ])('a plan %s: the free-server state stays (billing says the rest)', async (_n, row) => {
    boot({ realm: 'all' });
    answers(subs(row));
    expect(await readSetupState()).toEqual({ kind: 'waiting' });
  });
  it.each([
    ['the subscriptions read failing', failed, rentals()],
    ['the rentals read failing', subs(), failed],
    ['the subscriptions answer holding no list', { status: 200, body: { data: {} } } as Reply, rentals()],
    ['the rentals answer holding no list', subs(), { status: 200, body: { data: null } } as Reply],
  ] as const)('%s: a free-server reason is unknown (rejects), never shown', async (_n, sub, rent) => {
    boot({ realm: R1 });
    answers(sub, rent);
    await expect(readSetupState()).rejects.toMatchObject({ status: expect.any(Number) });
  });
  it('a paid read failing while the claim names no free-server reason: the empty state as before', async () => {
    boot({ realm: 'all' });
    answers(failed, rentals(), { status: 200, body: { data: { claim_blocked_reason: 'already_claimed' } } });
    expect(await readSetupState()).toEqual({ kind: 'empty', freeSetup: false, claimed: true });
  });
  it('a live plan proves it even when the rentals read fails', async () => {
    boot({ realm: 'all' });
    answers(subs(live), failed);
    expect(await readSetupState()).toEqual({ kind: 'empty', freeSetup: false });
  });
  it('a plan being set up while the rentals read fails: unknown (a live rental could be there)', async () => {
    boot({ realm: 'all' });
    answers(subs(settingUp), failed);
    await expect(readSetupState()).rejects.toMatchObject({ status: expect.any(Number) });
  });
  it('a reinstalled account with a live plan: Create offered (room maybe), Rent too', async () => {
    boot({ realm: 'all' });
    onFetch((c) => (isList(c) ? { status: 200, body: { data: { computers: [{ server_expired: true, status: 'host_reinstalled' }] } } } : isGate(c) ? waiting : isSubs(c) ? subs(live) : isRentals(c) ? rentals() : c.url.includes('/servers') ? { status: 200, body: { data: [] } } : { status: 404, body: {} }));
    expect(await readSetupState()).toEqual({ kind: 'reinstalled', room: 'maybe' });
  });
  it.each([
    ['a live plan (not in the servers list): maybe, so Create is offered', subs(live), rentals(), 'maybe'],
    ['a live rental (its server is in the list): the list\'s own answer, a full server is never room', subs(), rentals(rental), 'none'],
    ['a live plan and a live rental: maybe (the plan is not in the list)', subs(live), rentals(rental), 'maybe'],
  ] as const)('a reinstalled account with %s', async (_n, sub, rent, room) => {
    boot({ realm: 'all' });
    const full = { status: 200, body: { data: [{ id: 'r1', status: 'active', server: { id: 's1', name: 'n12', is_vm: false, computer_capacity: { used: 3, max: 3 } } }] } };
    onFetch((c) => (isList(c) ? { status: 200, body: { data: { computers: [{ server_expired: true, status: 'host_reinstalled' }] } } } : isGate(c) ? waiting : isSubs(c) ? sub : isRentals(c) ? rent : c.url.includes('/servers') ? full : { status: 404, body: {} }));
    expect(await readSetupState()).toEqual({ kind: 'reinstalled', room });
  });
  it('an expired server and a live plan: empty (Get a computer), never only Renew', async () => {
    boot({ realm: 'all' });
    answers(subs(live), rentals(), waiting, gone);
    expect(await readSetupState()).toEqual({ kind: 'empty', freeSetup: false });
  });
  it('an expired server and a plan being set up: paidSetup (the new plan is on its way), never only Renew', async () => {
    boot({ realm: 'all' });
    answers(subs(settingUp), rentals(), waiting, gone);
    expect(await readSetupState()).toEqual({ kind: 'paidSetup' });
  });
  it.each([
    ['no plan', subs(), rentals(), {}],
    ['a plan that ended', subs({ ...live, state: 'terminated' }), rentals(), {}],
    ['a plan on hold', subs({ ...live, state: 'held' }), rentals(), { standing: true }],
    ['a plan to pay', subs({ ...live, state: 'past_due' }), rentals(), { standing: true }],
    ['a rental on hold', subs(), rentals({ ...rental, status: 'suspended' }), { standing: true }],
    ['the subscriptions read failing', failed, rentals(), { standing: true }],
    ['the rentals read failing', subs(), failed, { standing: true }],
  ] as const)('an expired server and %s: expired stays, and says whether a server may still stand', async (_n, sub, rent, more) => {
    boot({ realm: 'all' });
    answers(sub, rent, waiting, gone);
    expect(await readSetupState()).toEqual({ kind: 'expired', ...more });
  });
  it.each([
    ['its servers read empty', [], {}],
    ['another server of its own that is full', [{ id: 'r1', status: 'active', server: { id: 's1', name: 'n12', is_vm: false, computer_capacity: { used: 3, max: 3 } } }], { standing: true }],
    ['its servers unread', null, { standing: true }],
  ] as const)('an expired server and %s: says whether a server may still stand', async (_n, list, more) => {
    boot({ realm: 'all' });
    const servers = reply(serversRoute, list ? { status: 200, body: { data: list } } : { status: 500, body: {} });
    installTransport(fixtureTransport([servers, ...setupFixtures('expired', { full: true })]));
    expect(await readSetupState()).toEqual({ kind: 'expired', ...more });
  });
  // A realm's host says a slice is there, never how full it is: the account's own list does.
  const slice = (cap?: { used: number; max: number }, more: object = {}) => ({ id: 'r1', status: 'active', is_free_tier: true, server: { id: 's1', name: 'n12', is_vm: true, ...more, ...(cap ? { computer_capacity: cap } : {}) } });
  const whole = { id: 'r2', status: 'active', server: { id: 's2', name: 'n13', is_vm: false } };
  it.each([
    ['a free server that is full', [slice()], [slice({ used: 1, max: 1 })], {}, { blocked: 'full' }],
    ['a free server with room', [slice()], [slice({ used: 0, max: 1 })], {}, {}],
    ['a free server whose count nobody says', [slice()], [slice()], {}, {}],
    ['a free server, the account\'s own list unread', [slice()], null, {}, {}],
    ['a full free server beside a whole machine', [slice(), whole], [slice({ used: 1, max: 1 }), whole], {}, {}],
    ['a server that is not ready yet', [slice(undefined, { is_ready: false })], [slice({ used: 1, max: 1 })], {}, {}],
    ['no server that takes one and an unpaid plan', [], [], { state: 'past_due' }, { blocked: 'renew' }],
    ['no server listed in this realm and nothing owed', [], [], null, {}],
  ] as const)('an empty realm of an account with computers elsewhere, %s: says what stands in the way of a new one', async (_n, here, all, plan, more) => {
    boot({ realm: R1 });
    const list = (data: readonly unknown[] | null) => (data ? { status: 200, body: { data } } : { status: 500, body: {} });
    const plans = plan && 'state' in plan ? [reply(commerceRoutes.subsListRoute, subs({ ...live, ...plan }))] : [];
    installTransport(fixtureTransport([reply(serversRoute, list(here)), reply(accountServersRoute, list(all)), ...plans, ...setupFixtures('provisioning', { full: true, accountComputers: true })]));
    const got = await readSetupState();
    expect(got).toMatchObject({ kind: 'empty', accountComputers: true, ...more });
    if (!('blocked' in more)) expect(got).not.toHaveProperty('blocked');
  });
  it('an expired server and a pool that could not be read: a server may still stand', async () => {
    boot({ realm: 'all' });
    const rules = setupFixtures('expired', { full: true });
    const pools = rules.find((r) => r.route.path === '/pools')!.route;
    installTransport(fixtureTransport([reply(pools, { status: 200, body: { data: [{ id: 'unreadable' }] } }), ...rules]));
    expect(await readSetupState()).toEqual({ kind: 'expired', standing: true });
  });
  it('a live plan on the second page of subscriptions still counts', async () => {
    boot({ realm: 'all' });
    const closed = { ...live, state: 'terminated' };
    onFetch((c) => (isList(c) ? empty : isGate(c) ? waiting : isRentals(c) ? rentals() : isSubs(c) ? (c.url.includes('offset=0') ? { status: 200, body: { data: [closed, closed], total: 3, limit: 2, offset: 0 } } : { status: 200, body: { data: [live], total: 3, limit: 2, offset: 2 } }) : { status: 404, body: {} }));
    expect(await readSetupState()).toEqual({ kind: 'empty', freeSetup: false });
    expect(calls.filter(isSubs).map((c) => /offset=(\d+)/.exec(c.url)?.[1])).toEqual(['0', '2']);
  });
  it('a plan being set up on the first page and a live one on the second: empty (every page is read)', async () => {
    boot({ realm: 'all' });
    onFetch((c) => (isList(c) ? empty : isGate(c) ? waiting : isRentals(c) ? rentals() : isSubs(c) ? (c.url.includes('offset=0') ? { status: 200, body: { data: [settingUp], total: 2, limit: 1, offset: 0 } } : { status: 200, body: { data: [live], total: 2, limit: 1, offset: 1 } }) : { status: 404, body: {} }));
    expect(await readSetupState()).toEqual({ kind: 'empty', freeSetup: false });
  });
  it('more subscriptions than the pages read: unknown, never "no plan"', async () => {
    boot({ realm: 'all' });
    const closed = { ...live, state: 'terminated' };
    answers({ status: 200, body: { data: [closed], total: 5000, limit: 1, offset: 0 } });
    await expect(readSetupState()).rejects.toMatchObject({ status: expect.any(Number) });
  });
  it.each([
    ['no plan, rental or order', subs(), rentals(), true],
    ['an ended plan and an ended rental', subs({ ...live, state: 'terminated' }), rentals({ ...rental, status: 'expired' }), true],
    ['the free server\'s own row', subs(), rentals({ ...rental, status: 'hold', is_free_tier: true }), true],
    ['a plan past due', subs({ ...live, state: 'past_due' }), rentals(), undefined],
    ['a plan on hold', subs({ ...live, state: 'held' }), rentals(), undefined],
    ['a plan with a change running', subs({ ...live, active_operation_id: 'op1' }), rentals(), undefined],
    ['a plan state this Hub does not know', subs({ ...live, state: 'later_state' }), rentals(), undefined],
    ['a rented server on hold', subs(), rentals({ ...rental, status: 'hold' }), undefined],
  ] as const)('on the free list with %s: nothingPaid %s', async (_n, sub, rent, nothing) => {
    boot({ realm: 'all' });
    const orders = subs();
    onFetch((c) => (isList(c) ? empty : isGate(c) ? waiting : isSubs(c) ? sub : isRentals(c) ? rent : c.url.includes('/reservations') ? orders : { status: 404, body: {} }));
    const state = await readSetupState();
    expect(state.kind).toBe('waiting');
    expect(state.nothingPaid).toBe(nothing);
  });
  it('orders that could not be read: nothingPaid is not said', async () => {
    boot({ realm: 'all' });
    answers(subs());
    expect((await readSetupState()).nothingPaid).toBeUndefined();
  });
  it('paidPlaceable reads only a whole live row', () => {
    expect(paidPlaceable(live, Date.parse('2026-12-03T00:00:00Z'))).toBe(true);
    expect(paidPlaceable(null)).toBe(false);
    expect(paidPlaceable({ ...live, state: 'ACTIVE' })).toBe(false);
  });
  it('paidSettingUp reads only an exact provisioning state', () => {
    expect(paidSettingUp(settingUp)).toBe(true);
    expect(paidSettingUp({ ...settingUp, state: 'Provisioning' })).toBe(false);
    expect(paidSettingUp(live)).toBe(false);
    expect(paidSettingUp(null)).toBe(false);
    expect(paidSettingUp('provisioning')).toBe(false);
  });
});

describe('readSetupState with a rental', () => {
  it('a live rental on the free-server check\'s list: empty (Get a computer), never checkWaiting', async () => {
    boot({ realm: 'all' });
    answers(subs(), rentals(rental), checkWaiting);
    expect(await readSetupState()).toEqual({ kind: 'empty', freeSetup: false });
  });
  it('a live rental proves it even when the subscriptions read fails', async () => {
    boot({ realm: 'all' });
    answers(failed, rentals(rental));
    expect(await readSetupState()).toEqual({ kind: 'empty', freeSetup: false });
  });
  it('a live rental beside an expired computer: empty, never only Renew', async () => {
    boot({ realm: 'all' });
    answers(subs(), rentals(rental), waiting, gone);
    expect(await readSetupState()).toEqual({ kind: 'empty', freeSetup: false });
  });
  it.each([
    ['ended', { ...rental, status: 'expired' }],
    ['on hold', { ...rental, status: 'hold' }],
    ['terminated', { ...rental, status: 'terminated' }],
    ['the free server', { ...rental, is_free_tier: true }],
  ])('a rental %s: the free-server state stays', async (_n, row) => {
    boot({ realm: 'all' });
    answers(subs(), rentals(row));
    expect(await readSetupState()).toEqual({ kind: 'waiting' });
  });
  it('liveRental reads only an exact active, non-free row', () => {
    expect(liveRental(rental)).toBe(true);
    expect(liveRental({ ...rental, status: 'ACTIVE' })).toBe(false);
    expect(liveRental({ ...rental, is_free_tier: true })).toBe(false);
    expect(liveRental(null)).toBe(false);
  });
});

describe('paidSetupPollMs', () => {
  it('reads every ms first, then slower, then stops; never after a failed read', () => {
    expect(paidSetupPollMs(0, false)).toBe(paidSetupPoll.ms);
    expect(paidSetupPollMs(paidSetupPoll.fast - 1, false)).toBe(paidSetupPoll.ms);
    expect(paidSetupPollMs(paidSetupPoll.fast, false)).toBe(paidSetupPoll.slowMs);
    expect(paidSetupPollMs(paidSetupPoll.max, false)).toBe(false);
    expect(paidSetupPollMs(0, true)).toBe(false);
  });
});
