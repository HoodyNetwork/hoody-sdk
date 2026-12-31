// setup.test.tsx: the account setup state and the per-account setup-retry minute (the sends are the pages', setupLocks).
import { QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { commerceRoutes, walkReservations } from './commerce';
import { bump, capture } from './ctx';
import { queryClient } from './query';
import { redeemedWithoutServer, parseFreePlan, policyChanged, claimRetryMinute, readSetupState, reinstalledOffers, resetSetup, retrySetupWait, setupFixtures, useSetupState, type SetupState } from './setup';
import { fixtureTransport, installTransport, reply } from './transport';
import { boot, calls, onFetch, OTHER, R1, signIn, type Call, type Reply } from './test/env';

afterEach(() => { resetSetup(); vi.useRealTimers(); });

const isList = (c: Call) => c.url.includes('/computers?');
const isGate = (c: Call) => c.url.endsWith('/users/me/free-tier-status?eligibility=full');
// No paid server: the subscriptions and the rentals answer empty lists (setup.paid.test.tsx covers the paid reads);
// any other read is not found.
const noPaid = (c: Call): Reply => (c.url.includes('/subserver-subscriptions') ? { status: 200, body: { data: [], total: 0, limit: 200, offset: 0 } } : c.url.endsWith('/rentals') ? { status: 200, body: { data: [] } } : { status: 404, body: {} });
function answers(list: Reply, gate: Reply) { onFetch((c) => (isList(c) ? list : isGate(c) ? gate : noPaid(c))); }
const rows = (...r: unknown[]) => ({ status: 200, body: { data: { computers: r } } });
const gate = (d: unknown) => ({ status: 200, body: { data: d } });

describe('readSetupState', () => {
  it.each([
    ['an expired server wins', rows({ server_expired: true }), gate({ gate_enabled: true, claim_blocked_reason: 'invite_required' }), { kind: 'expired' }],
    // host_reinstalled: a reinstalled server's computer says more than an ended one, wherever it sits on the page.
    ['a reinstalled server wins', rows({ server_expired: true, status: 'host_reinstalled' }), gate({ gate_enabled: true, claim_blocked_reason: 'invite_required' }), { kind: 'reinstalled', room: null }],
    ['a reinstalled server wins over an ended one', rows({ server_expired: true, status: 'stopped' }, { server_expired: true, status: 'host_reinstalled' }), gate({ claim_blocked_reason: 'none' }), { kind: 'reinstalled', room: null }],
    ['an ended server alone stays expired', rows({ server_expired: true, status: 'stopped' }), gate({ claim_blocked_reason: 'none' }), { kind: 'expired' }],
    ['host_reinstalled without the expiry flag proves nothing', rows({ status: 'host_reinstalled' }), gate({ claim_blocked_reason: 'mailbox_already_used' }), { kind: 'mailbox' }],
    ['mailbox used', rows(), gate({ claim_blocked_reason: 'mailbox_already_used' }), { kind: 'mailbox' }],
    ['invite needed (gate on)', rows(), gate({ gate_enabled: true, claim_blocked_reason: 'invite_required', signup_code_failed: true }), { kind: 'invite', signupCodeFailed: true }],
    ['pool empty', rows(), gate({ gate_enabled: true, claim_blocked_reason: 'pool_empty' }), { kind: 'capacity' }],
    // On the list for a free server: only an exact true with pool_empty is waiting; anything else is no promise.
    ['pool empty, on the list: waiting', rows(), gate({ gate_enabled: true, claim_blocked_reason: 'pool_empty', free_server_waiting: true }), { kind: 'waiting' }],
    ['pool empty, gate off, on the list: waiting', rows(), gate({ gate_enabled: false, claim_blocked_reason: 'pool_empty', free_server_waiting: true }), { kind: 'waiting' }],
    ['pool empty, not on the list: capacity', rows(), gate({ gate_enabled: true, claim_blocked_reason: 'pool_empty', free_server_waiting: false }), { kind: 'capacity' }],
    ['pool empty, a flag that is not a boolean true: capacity, never a promise', rows(), gate({ claim_blocked_reason: 'pool_empty', free_server_waiting: 'true' }), { kind: 'capacity' }],
    ['an expired server wins over waiting', rows({ server_expired: true }), gate({ claim_blocked_reason: 'pool_empty', free_server_waiting: true }), { kind: 'expired' }],
    ['a mailbox refusal wins over a stray flag', rows(), gate({ claim_blocked_reason: 'mailbox_already_used', free_server_waiting: true }), { kind: 'mailbox' }],
    ['an invite refusal wins over a stray flag', rows(), gate({ gate_enabled: true, claim_blocked_reason: 'invite_required', free_server_waiting: true }), { kind: 'invite', signupCodeFailed: false }],
  ] as const)('%s', async (_n, list, g, want) => {
    boot({ realm: R1 });
    answers(list, g);
    expect(await readSetupState()).toEqual(want);
  });
  it.each([
    ['both reads failing', { status: 500, body: {} }, { status: 503, body: {} }],
    ['only the free-tier read failing (no gate answer is no proof of provisioning)', rows(), { status: 503, body: {} }],
    ['only the containers read failing (no proof of no expired server)', { status: 500, body: {} }, gate({ gate_enabled: true, claim_blocked_reason: 'invite_required' })],
  ] as const)('%s rejects (the state stays unknown, never a guess)', async (_n, list, g) => {
    boot({ realm: R1 });
    answers(list, g);
    await expect(readSetupState()).rejects.toMatchObject({ status: expect.any(Number) });
  });
  // The free server is on hold, under review, or waits on a recent email change: each is its own state (never the
  // unknown read error), in every view. Only known values are read from the hold; anything else is absent.
  const hold = (h: Record<string, unknown>) => ({ kind: 'timed', release_at: null, next_action: 'wait', review_state: 'none', denied_reason: null, ...h });
  it.each([
    ['review pending', gate({ claim_blocked_reason: 'hold_review', hold: hold({ kind: 'review', next_action: 'review_pending', review_state: 'pending' }) }), { kind: 'review', denied: false }],
    ['review declined, with the reason given to the person (trimmed)', gate({ claim_blocked_reason: 'hold_review', hold: hold({ kind: 'review', next_action: 'use_invite', review_state: 'denied', denied_reason: '  Too many accounts from one network.  ' }) }), { kind: 'review', denied: true, deniedReason: 'Too many accounts from one network.' }],
    ['review declined, no reason said', gate({ claim_blocked_reason: 'hold_review', hold: hold({ kind: 'review', next_action: 'use_invite', review_state: 'denied' }) }), { kind: 'review', denied: true }],
    ['review declined, a reason that is not text: none shown', gate({ claim_blocked_reason: 'hold_review', hold: hold({ review_state: 'denied', denied_reason: { html: '<b>x</b>' } }) }), { kind: 'review', denied: true }],
    ['a reason on a review that is not declined is never shown', gate({ claim_blocked_reason: 'hold_review', hold: hold({ review_state: 'pending', denied_reason: 'old words' }) }), { kind: 'review', denied: false }],
    ['review with no hold object: under review, not declined', gate({ claim_blocked_reason: 'hold_review' }), { kind: 'review', denied: false }],
    ['review with an unknown review state: not declined', gate({ claim_blocked_reason: 'hold_review', hold: hold({ review_state: 'later_state', denied_reason: 'x' }) }), { kind: 'review', denied: false }],
    ['on hold until a time', gate({ claim_blocked_reason: 'hold_waiting', hold: hold({ release_at: '2030-01-02T15:04:00.000Z' }) }), { kind: 'held', claim: false, releaseAt: '2030-01-02T15:04:00.000Z' }],
    ['on hold, no time said: on hold with no end, never ended', gate({ claim_blocked_reason: 'hold_waiting', hold: hold({}) }), { kind: 'held', claim: false }],
    // The time has passed and the answer still says wait (a limit holds the claim back for now): ended, the server adds
    // it by itself; the past time is never shown.
    ['on hold, wait with a past time: ended, no time', gate({ claim_blocked_reason: 'hold_waiting', free_server_waiting: false, hold: hold({ release_at: '2020-01-01T00:00:00.000Z' }) }), { kind: 'held', claim: false, ended: true }],
    ['on hold, a time that is no date: none shown', gate({ claim_blocked_reason: 'hold_waiting', hold: hold({ release_at: 'soon' }) }), { kind: 'held', claim: false }],
    ['on hold with no hold object: waits, never a claim on a guess', gate({ claim_blocked_reason: 'hold_waiting' }), { kind: 'held', claim: false }],
    ['on hold, the answer says claim: the claim is offered', gate({ claim_blocked_reason: 'hold_waiting', hold: hold({ release_at: '2026-01-01T00:00:00.000Z', next_action: 'claim' }) }), { kind: 'held', claim: true, releaseAt: '2026-01-01T00:00:00.000Z' }],
    ['a hold that has ended (reason none, hold says claim): the claim is offered', gate({ claim_blocked_reason: 'none', hold: hold({ release_at: '2026-01-01T00:00:00.000Z', next_action: 'claim' }) }), { kind: 'held', claim: true }],
    // A claim the server says would pass (reason none) while the hold's own action still says otherwise (something on
    // the account releases it at the claim): the claim is offered, never the plain empty state.
    ['reason none with a hold that says wait: the claim is offered', gate({ claim_blocked_reason: 'none', can_claim: true, hold: hold({ release_at: '2030-01-02T15:04:00.000Z' }) }), { kind: 'held', claim: true }],
    ['reason none with a review hold pending: the claim is offered', gate({ claim_blocked_reason: 'none', can_claim: true, hold: hold({ kind: 'review', next_action: 'review_pending', review_state: 'pending' }) }), { kind: 'held', claim: true }],
    ['reason none with a declined review: the claim is offered, no reason shown', gate({ claim_blocked_reason: 'none', can_claim: true, hold: hold({ kind: 'review', next_action: 'use_invite', review_state: 'denied', denied_reason: 'x' }) }), { kind: 'held', claim: true }],
    ['a hold that has ended, no free server right now: capacity (check again), never a claim that yields nothing', gate({ claim_blocked_reason: 'pool_empty', free_server_waiting: false, hold: hold({ next_action: 'claim' }) }), { kind: 'capacity' }],
    ['a recent email change', gate({ claim_blocked_reason: 'email_change_window' }), { kind: 'emailChange' }],
    ['a mailbox refusal wins over a hold', gate({ claim_blocked_reason: 'mailbox_already_used', hold: hold({ next_action: 'claim' }) }), { kind: 'mailbox' }],
  ] as const)('held account: %s', async (_n, g, want) => {
    for (const realm of [R1, 'all'] as const) {
      boot({ realm });
      answers(rows(), g);
      expect(await readSetupState()).toEqual(want);
    }
  });
  it('held account: an expired server still wins over a hold', async () => {
    boot({ realm: R1 });
    answers(rows({ server_expired: true }), gate({ claim_blocked_reason: 'hold_review', hold: hold({ review_state: 'pending' }) }));
    expect(await readSetupState()).toEqual({ kind: 'expired' });
  });
  it('held account: a declined reason is cut at 500 characters', async () => {
    boot({ realm: R1 });
    answers(rows(), gate({ claim_blocked_reason: 'hold_review', hold: hold({ review_state: 'denied', denied_reason: 'a'.repeat(900) }) }));
    expect(((await readSetupState()) as SetupState).deniedReason).toHaveLength(500);
  });
  it('held account: a declined reason is cut by characters, never inside one (499 letters and an emoji stay whole)', async () => {
    boot({ realm: R1 });
    const why = 'a'.repeat(499) + '\u{1F600}';
    answers(rows(), gate({ claim_blocked_reason: 'hold_review', hold: hold({ review_state: 'denied', denied_reason: why + 'tail' }) }));
    expect(((await readSetupState()) as SetupState).deniedReason).toBe(why);
  });
  it('held account: no hold, reason none, stays the plain empty state', async () => {
    boot({ realm: 'all' });
    answers(rows(), gate({ claim_blocked_reason: 'none', hold: null }));
    expect(await readSetupState()).toEqual({ kind: 'empty', freeSetup: true });
  });
  it.each([
    ['review', {}, { kind: 'review', denied: false }],
    ['review', { denied: true, deniedReason: 'Why.' }, { kind: 'review', denied: true, deniedReason: 'Why.' }],
    ['held', {}, { kind: 'held', claim: false, releaseAt: '2030-01-02T15:04:00.000Z' }],
    ['held', { releaseAt: null }, { kind: 'held', claim: false }],
    ['held', { releaseAt: '2020-01-01T00:00:00.000Z' }, { kind: 'held', claim: false, ended: true }],
    ['held', { claim: true }, { kind: 'held', claim: true }],
    ['emailChange', {}, { kind: 'emailChange' }],
  ] as const)('setupFixtures(%s, %o) answers that state', async (kind, o, want) => {
    boot({ realm: R1 });
    installTransport(fixtureTransport(setupFixtures(kind, o)));
    expect(await readSetupState()).toEqual({ ...want, nothingPaid: true });
  });
  // core-setup unknown: a state, "provisioning" included, is claimed only from a whole list read that
  // succeeded; a seen expired row proves "expired" on any page.
  const page = (r: unknown[], pagination?: unknown) => ({ status: 200, body: { data: { computers: r, ...(pagination ? { pagination } : {}) } } });
  const full = Array.from({ length: 100 }, () => ({}));
  it.each([
    ['a body without a containers list', { status: 200, body: { data: {} } }],
    ['a list with more pages and no expired row', page([{}], { totalPages: 2 })],
    ['a full page with no pagination and no expired row', page(full)],
  ] as const)('setup unknown: %s rejects (never provisioning or a gate state)', async (_n, list) => {
    boot({ realm: R1 });
    answers(list, gate({ gate_enabled: true, claim_blocked_reason: 'pool_empty' }));
    await expect(readSetupState()).rejects.toMatchObject({ kind: 'unavailable' });
  });
  it.each([
    ['an expired row on a page that is not the whole list is still expired', page([{}, { server_expired: true }], { totalPages: 3 }), { kind: 'expired' }],
    ['a full page the pagination calls the only one is whole', page(full, { totalPages: 1 }), { kind: 'empty', freeSetup: true }],
  ] as const)('setup unknown: %s', async (_n, list, want) => {
    boot({ realm: 'all' });
    answers(list, gate({ claim_blocked_reason: 'none' }));
    expect(await readSetupState()).toEqual(want);
  });
  // A reinstalled account: its computers are gone, so where a new one can go decides Create and Rent;
  // one more read of the server list, made only then. A failed read is null, never a guess.
  const isServers = (c: Call) => /\/servers(\?|$)/.test(c.url);
  const reinstalled = rows({ server_expired: true, status: 'host_reinstalled' });
  const srv = (...r: unknown[]) => ({ status: 200, body: { data: r } });
  it.each([
    ['an active dedicated server', srv({ status: 'active', server: { id: 's1', is_vm: false } }), 'room'],
    ['a row that says no status', srv({ server: { id: 's1' } }), 'room'],
    ['a slice whose gauge says room', srv({ status: 'active', server: { id: 's1', is_vm: true, computer_capacity: { used: 1, max: 2 } } }), 'room'],
    ['a full slice and an expired server', srv({ status: 'active', server: { is_vm: true, computer_capacity: { used: 2, max: 2 } } }, { status: 'expired', server: {} }), 'none'],
    ['no server', srv(), 'none'],
    // A realm host never sends a slice's gauge: a slice without one may be full ('maybe'); a dedicated server has no cap.
    ['a free slice without its gauge (a realm host)', srv({ status: 'active', is_free_tier: true, server: { id: 'f1', is_vm: true } }), 'maybe'],
    // A free server from a real rental row: its flags, not the synthesized entry, say it is capped.
    ['a free server from a real rental row without its gauge', srv({ id: 'rent1', status: 'active', is_free_tier: true, server: { id: 'f1' } }), 'maybe'],
    ['a paid slice without its gauge', srv({ status: 'active', is_free_tier: false, server: { id: 'p1', is_vm: true } }), 'maybe'],
    ['a slice without its gauge beside a dedicated server', srv({ status: 'active', is_free_tier: true, server: { is_vm: true } }, { status: 'active', server: { id: 's2', is_vm: false } }), 'room'],
    ['a full free slice', srv({ status: 'active', is_free_tier: true, server: { is_vm: true, computer_capacity: { used: 1, max: 1 } } }), 'none'],
    ['a body without a list', { status: 200, body: { data: {} } }, null],
    ['a failed read', { status: 500, body: {} }, null],
  ] as const)('reinstalled room: %s', async (_n, servers, room) => {
    boot({ realm: R1 });
    onFetch((c) => (isServers(c) ? servers : isList(c) ? reinstalled : isGate(c) ? gate({ claim_blocked_reason: 'none' }) : noPaid(c)));
    expect(await readSetupState()).toEqual({ kind: 'reinstalled', room });
  });
  it('an ended server alone never reads the server list; a reinstalled one reads it on the realm host', async () => {
    boot({ realm: R1 });
    onFetch((c) => (isServers(c) ? srv() : isList(c) ? rows({ server_expired: true }) : gate({ claim_blocked_reason: 'none' })));
    await readSetupState();
    expect(calls.some(isServers)).toBe(false);
    onFetch((c) => (isServers(c) ? srv() : isList(c) ? reinstalled : gate({ claim_blocked_reason: 'none' })));
    await readSetupState();
    expect(calls.find(isServers)!.url).toContain(`${R1}.`);
  });
  it('a context that moved on during the server read fails it (stale), never a guess', async () => {
    boot({ realm: R1 });
    onFetch(async (c) => { if (isServers(c)) { bump('switch'); return srv({ status: 'active' }); } return isList(c) ? reinstalled : gate({ claim_blocked_reason: 'none' }); });
    await expect(readSetupState()).rejects.toMatchObject({ stale: true });
  });
  it('the containers read includes expired and deleting ones on the realm host; the gate on the base host', async () => {
    boot({ realm: R1 });
    answers(rows(), gate({ claim_blocked_reason: 'none' }));
    await readSetupState();
    const list = calls.find(isList)!;
    expect(list.url).toContain(`${R1}.`);
    expect(list.url).toMatch(/include_expired=true/);
    expect(list.url).toMatch(/include_deleting=true/);
    expect(calls.find(isGate)!.url.startsWith('/api/v1/')).toBe(true);
  });
  it('a context that moved on fails the read (stale), never a guess', async () => {
    boot({ realm: R1 });
    onFetch(async (c) => { if (isGate(c)) bump('switch'); return isList(c) ? rows() : gate({ claim_blocked_reason: 'none' }); });
    await expect(readSetupState()).rejects.toMatchObject({ stale: true });
  });
  it('useSetupState reads under the page context', async () => {
    boot({ realm: R1 });
    answers(rows(), gate({ gate_enabled: true, claim_blocked_reason: 'pool_empty' }));
    const seen: (SetupState | undefined)[] = [];
    function Probe() { seen.push(useSetupState().data); return null; }
    render(<QueryClientProvider client={queryClient}><Probe /></QueryClientProvider>);
    await waitFor(() => expect(seen.at(-1)).toEqual({ kind: 'capacity' }));
  });
});

// "being prepared" only from a real provisioning signal. The free computer is the
// account's default one, in no realm; it is under way only once the free server is claimed (already_claimed).
describe('setup: provisioning only from a real signal', () => {
  // The account-wide list (base host, no include_expired) is told apart from setup's own containers read.
  const isAcct = (c: Call) => isList(c) && !c.url.includes('include_expired');
  function answers3(list: Reply, g: Reply, acct: Reply | (() => Reply)) {
    onFetch((c) => (isGate(c) ? g : isAcct(c) ? (typeof acct === 'function' ? acct() : acct) : isList(c) ? list : noPaid(c)));
  }
  it.each([
    ['all realms, the free server owned (already_claimed), nothing reports preparation: empty without free setup, never provisioning', 'all', gate({ gate_enabled: true, claim_blocked_reason: 'already_claimed' }), { kind: 'empty', freeSetup: false, claimed: true }],
    ['all realms, owned, gate off, an unready server and no job: empty, never provisioning', 'all', gate({ gate_enabled: false, claim_blocked_reason: 'already_claimed', has_free_server: true }), { kind: 'empty', freeSetup: false, claimed: true }],
    ['all realms, nothing claimed yet (can claim): empty, the free computer can be set up', 'all', gate({ gate_enabled: false, claim_blocked_reason: 'none' }), { kind: 'empty', freeSetup: true }],
    ['a realm, the free server claimed: empty (the free computer never lands in a realm)', R1, gate({ claim_blocked_reason: 'already_claimed' }), { kind: 'empty', freeSetup: false, accountComputers: true, claimed: true }],
    ['a realm, nothing claimed yet: empty, no free setup offered in a realm', R1, gate({ claim_blocked_reason: 'none' }), { kind: 'empty', freeSetup: false, accountComputers: true }],
    ['an empty pool with the gate off is capacity, never provisioning', 'all', gate({ gate_enabled: false, claim_blocked_reason: 'pool_empty' }), { kind: 'capacity' }],
    // A free server came: the next read retires the waiting card (owned, so never waiting again, whatever a stray flag says).
    ['all realms, the free server owned after waiting: empty, never waiting', 'all', gate({ claim_blocked_reason: 'already_claimed', free_server_waiting: true }), { kind: 'empty', freeSetup: false, claimed: true }],
    ['a realm, on the list: waiting (account-wide, like capacity)', R1, gate({ claim_blocked_reason: 'pool_empty', free_server_waiting: true }), { kind: 'waiting' }],
    ['a realm keeps the account facts: mailbox', R1, gate({ claim_blocked_reason: 'mailbox_already_used' }), { kind: 'mailbox' }],
  ] as const)('%s', async (_n, realm, g, want) => {
    boot({ realm });
    answers3(rows(), g, rows({}));
    expect(await readSetupState()).toEqual(want);
  });
  it.each([
    ['no reason at all', gate({})],
    ['an unknown reason', gate({ claim_blocked_reason: 'later_reason' })],
    ['no data', { status: 200, body: {} }],
    ['an invite reason with the gate off (an answer that does not hold together)', gate({ gate_enabled: false, claim_blocked_reason: 'invite_required' })],
  ] as const)('%s rejects as unknown, never provisioning', async (_n, g) => {
    boot({ realm: 'all' });
    answers(rows(), g);
    await expect(readSetupState()).rejects.toMatchObject({ kind: 'unavailable' });
  });
  const acctPage = (r: unknown[], pagination?: unknown) => ({ status: 200, body: { data: { computers: r, ...(pagination ? { pagination } : {}) } } });
  it.each([
    ['a row on the account-wide list: true', acctPage([{}], { totalPages: 5 }), true],
    ['a whole, empty account-wide list: false', acctPage([]), false],
    ['an empty page that is not the whole list: unknown (null)', acctPage([], { totalPages: 2 }), null],
    ['a failed account-wide read: unknown (null)', { status: 500, body: {} }, null],
    ['an account-wide answer without a list: unknown (null)', { status: 200, body: { data: {} } }, null],
  ] as const)('accountComputers in a realm: %s', async (_n, acct, want) => {
    boot({ realm: R1 });
    answers3(rows(), gate({ claim_blocked_reason: 'none' }), acct);
    // Without a computer and without a server the free one can be claimed: said, since freeSetup is for all realms only.
    expect(await readSetupState()).toEqual({ kind: 'empty', freeSetup: false, accountComputers: want, ...(want === false ? { noServer: true } : {}) });
  });
  it('the account-wide read is page 1, limit 1 on the base host, made only for empty in a realm', async () => {
    boot({ realm: R1 });
    answers3(rows(), gate({ claim_blocked_reason: 'none' }), rows());
    await readSetupState();
    const acct = calls.filter(isAcct);
    expect(acct).toHaveLength(1);
    expect(acct[0]!.url.startsWith('/api/v1/computers?')).toBe(true);
    expect(acct[0]!.url).toMatch(/page=1/);
    expect(acct[0]!.url).toMatch(/limit=1(&|$)/);
    for (const [realm, g] of [['all', { claim_blocked_reason: 'none' }], ['all', { claim_blocked_reason: 'already_claimed' }], [R1, { claim_blocked_reason: 'mailbox_already_used' }]] as const) {
      boot({ realm });
      answers3(rows(), gate(g), rows({}));
      await readSetupState();
      expect(calls.filter(isAcct)).toHaveLength(0);
    }
  });
  it('a context that moves on during the account-wide read fails the read (stale)', async () => {
    boot({ realm: R1 });
    answers3(rows(), gate({ claim_blocked_reason: 'none' }), () => { bump('switch'); return rows({}); });
    await expect(readSetupState()).rejects.toMatchObject({ stale: true });
  });
  it('another account signed in during the account-wide read: the read rejects, never an empty answer', async () => {
    boot({ realm: R1 });
    answers3(rows(), gate({ claim_blocked_reason: 'none' }), () => { signIn(OTHER, 'sid0000000000002'); return rows({}); });
    await expect(readSetupState()).rejects.toMatchObject({ superseded: true });
  });
  it('the account-wide read refused unsent because the session was replaced (superseded, not stale): rejects', async () => {
    boot({ realm: R1 });
    const base = fixtureTransport(setupFixtures('empty'));
    installTransport({
      ...base,
      hoody: (m, url, body, opts, meta) => {
        if (url.includes('/computers') && !url.includes('include_expired')) { signIn(OTHER, 'sid0000000000002'); return Promise.reject({ status: 401, superseded: true }); }
        return base.hoody(m, url, body, opts, meta);
      },
    });
    await expect(readSetupState()).rejects.toMatchObject({ superseded: true });
  });
  it.each([
    ['provisioning', R1, {}, { kind: 'empty', freeSetup: false, accountComputers: false, claimed: true }],
    ['provisioning', 'all', {}, { kind: 'empty', freeSetup: false, claimed: true }],
    ['empty', 'all', {}, { kind: 'empty', freeSetup: true }],
    ['empty', R1, {}, { kind: 'empty', freeSetup: false, accountComputers: false, noServer: true }],
    ['empty', R1, { accountComputers: true }, { kind: 'empty', freeSetup: false, accountComputers: true }],
    ['waiting', 'all', {}, { kind: 'waiting', nothingPaid: true }],
    ['waiting', R1, {}, { kind: 'waiting', nothingPaid: true }],
    ['capacity', 'all', {}, { kind: 'capacity', nothingPaid: true }],
    ['expired', R1, {}, { kind: 'expired' }],
    ['reinstalled', R1, {}, { kind: 'reinstalled', room: 'none' }],
    ['reinstalled', 'all', {}, { kind: 'reinstalled', room: 'none' }],
    ['reinstalled', R1, { servers: true }, { kind: 'reinstalled', room: 'room' }],
    ['reinstalled', 'all', { servers: true }, { kind: 'reinstalled', room: 'room' }],
  ] as const)('setupFixtures(%s) on %s makes the read answer it', async (k, realm, o, want) => {
    boot({ realm });
    installTransport(fixtureTransport(setupFixtures(k, o)));
    expect(await readSetupState()).toEqual(want);
  });
});

describe('reinstalledOffers', () => {
  it.each([
    ['room', { create: true, rent: false }],
    ['maybe', { create: true, rent: true }],
    ['none', { create: false, rent: true }],
    [null, { create: false, rent: true }],
    [undefined, { create: false, rent: true }],
  ] as const)('%s', (room, want) => {
    expect(reinstalledOffers(room)).toEqual({ ...want, reserved: false, unread: false });
  });
  // The reservations could not be read: one may be paid for already, so no server is offered beside it.
  it.each([
    ['room', { create: true, rent: false, reserved: false, unread: false }],
    ['maybe', { create: true, rent: false, reserved: false, unread: true }],
    ['none', { create: false, rent: false, reserved: false, unread: true }],
    [null, { create: false, rent: false, reserved: false, unread: true }],
  ] as const)('%s, with reservations that could not be read', (room, want) => {
    expect(reinstalledOffers(room, undefined, true)).toEqual(want);
    expect(reinstalledOffers(room, true, true)).toEqual(reinstalledOffers(room, true));
  });
  // A machine that is reserved stands where Rent would: never a second one beside it, and nothing to wait for with room.
  it.each([
    ['room', { create: true, rent: false, reserved: false }],
    ['maybe', { create: true, rent: false, reserved: true }],
    ['none', { create: false, rent: false, reserved: true }],
    [null, { create: false, rent: false, reserved: true }],
  ] as const)('%s, with a reservation that is pending', (room, want) => {
    expect(reinstalledOffers(room, true)).toEqual({ ...want, unread: false });
  });
});

describe('the setup-retry minute (claimRetryMinute)', () => {
  it('belongs to the shown account: a realm switch keeps it, an account change resets it', () => {
    boot();
    resetSetup();
    expect(claimRetryMinute()).not.toBeNull();
    expect(retrySetupWait()).toBeGreaterThan(59000);
    expect(claimRetryMinute()).toBeNull();
    bump('switch');
    expect(retrySetupWait()).toBeGreaterThan(0);
    bump('account');
    expect(retrySetupWait()).toBe(0);
    expect(claimRetryMinute()).not.toBeNull();
  });
});

describe('full free plan availability', () => {
  const denied = { free_eligible: false, free_ineligibility_reason: 'not_available', gate_enabled: false, unlocked: false,
    has_free_server: false, can_claim: false, claim_blocked_reason: 'not_available', signup_code_failed: false, hold: null,
    free_server_waiting: false, claim_check: null };
  const allowed = { free_eligible: true, free_ineligibility_reason: null };
  const parse = (change: Record<string, unknown>) => parseFreePlan({ statusCode: 200, message: 'Free-tier status retrieved', data: { ...denied, ...change } });
  it('separates policy from a base, an extra and a replacement', () => {
    expect(parse({})).toMatchObject({ policy: 'unavailable', offer: false, next: { kind: 'unavailable' } });
    expect(parse({ has_free_server: true })).toMatchObject({ holding: true, offer: false });
    expect(parse({ has_free_server: true, claim_blocked_reason: 'already_claimed' })).toMatchObject({ holding: true, next: null });
    for (const policy of [{}, allowed]) for (const has_free_server of [true, false]) {
      expect(parse({ ...policy, has_free_server, claim_blocked_reason: 'replacement_pending' })).toMatchObject({ offer: false, next: { kind: 'replacing' } });
    }
    expect(parse({ ...allowed, claim_blocked_reason: 'none', can_claim: true })).toMatchObject({ offer: true, next: { claim: true } });
    expect(parseFreePlan({ data: { claim_blocked_reason: 'none' } }).policy).toBe('legacy');
  });
  it.each(Object.keys(denied))('requires %s on a full reply', key => {
    const partial: Record<string, unknown> = { ...denied };
    delete partial[key];
    expect(() => parseFreePlan({ statusCode: 200, message: 'OK', data: partial })).toThrow();
  });
  it.each([allowed, { free_eligible: 'false' }, { free_ineligibility_reason: null }, { claim_blocked_reason: 'already_claimed' },
    { claim_blocked_reason: 'none', can_claim: true }, { hold: {} }, { free_server_waiting: true }, { signup_code_failed: true },
    { ...allowed, claim_blocked_reason: 'hold_waiting' }, { ...allowed, claim_blocked_reason: 'check_phone' },
    { ...allowed, claim_blocked_reason: 'invite_required' }])('rejects contradictory evidence %j', change => {
    expect(() => parse(change)).toThrow();
  });
  it.each(['unavailable', 'replacing', 'paidReserved', 'owned', 'invite'] as const)('uses the %s fixture over the wire', async kind => {
    boot({ realm: 'all' });
    installTransport(fixtureTransport(setupFixtures(kind, { full: true })));
    expect(await readSetupState()).toMatchObject({ kind });
  });
  // The state stays the reinstalled server's (its computers are deleted in Projects); a new machine that is reserved is
  // said beside it, as it is beside a server that ended.
  const reservation = (state: string, id: string, total = 1) => reply(commerceRoutes.reservationsRoute, { status: 200, body: { data: [{ id, state }], total, limit: 200, offset: 0 } });
  it.each([
    ['reinstalled', 'a reservation that is pending', reservation('pending', '1'.repeat(24)), {}, { kind: 'reinstalled', room: 'none', reserved: true }],
    ['reinstalled', 'the same beside a server with room', reservation('pending', '1'.repeat(24)), { servers: true }, { kind: 'reinstalled', room: 'room', reserved: true }],
    ['reinstalled', 'a reservation that is refunded', reservation('refunded', '2'.repeat(24)), {}, { kind: 'reinstalled', room: 'none' }],
    ['reinstalled', 'reservations that cannot be read', reply(commerceRoutes.reservationsRoute, { status: 500, body: {} }), {}, { kind: 'reinstalled', room: 'none', reservedUnread: true }],
    ['expired', 'a reservation that is pending', reservation('pending', '1'.repeat(24)), {}, { kind: 'expired', reserved: true }],
    ['expired', 'reservations that cannot be read', reply(commerceRoutes.reservationsRoute, { status: 500, body: {} }), {}, { kind: 'expired', reservedUnread: true }],
    ['expired', 'nothing reserved', reservation('refunded', '2'.repeat(24)), {}, { kind: 'expired' }],
    // One row of two came: the other may be pending.
    ['reinstalled', 'a refunded reservation and one that did not come', reservation('refunded', '2'.repeat(24), 2), {}, { kind: 'reinstalled', room: 'none', reservedUnread: true }],
    ['expired', 'a refunded reservation and one that did not come', reservation('refunded', '2'.repeat(24), 2), {}, { kind: 'expired', reservedUnread: true }],
    // A paid plan being set up is the next server, unless one takes a computer already.
    ['reinstalled', 'a paid plan being set up', reservation('refunded', '2'.repeat(24)), { settingUp: true }, { kind: 'paidSetup' }],
    ['reinstalled', 'a paid plan being set up and a reservation that is pending', reservation('pending', '1'.repeat(24)), { settingUp: true }, { kind: 'paidSetup', reserved: true }],
    ['reinstalled', 'a paid plan being set up beside a server with room', reservation('refunded', '2'.repeat(24)), { settingUp: true, servers: true }, { kind: 'reinstalled', room: 'room' }],
    ['expired', 'a pending reservation and one that did not come', reservation('pending', '1'.repeat(24), 2), {}, { kind: 'expired', reserved: true }],
  ] as const)('%s, with %s', async (kind, _n, rule, o, want) => {
    boot({ realm: 'all' });
    installTransport(fixtureTransport([rule, ...setupFixtures(kind, { full: true, ...o })]));
    expect(await readSetupState()).toEqual(want);
  });
  // One failed read is no proof that the order is gone: the person would pay for a second server.
  it.each(['reinstalled', 'expired'] as const)('%s: a reservation that was pending is still said when the next read of the reservations fails', async (kind) => {
    boot({ realm: 'all' });
    let down = false;
    let state = 'pending';
    const orders = reply(commerceRoutes.reservationsRoute, () => (down ? { status: 500, body: {} } : { status: 200, body: { data: [{ id: '3'.repeat(24), state }], total: 1, limit: 200, offset: 0 } }));
    installTransport(fixtureTransport([orders, ...setupFixtures(kind, { full: true })]));
    expect(await readSetupState()).toMatchObject({ kind, reserved: true });
    down = true;
    const failed = await readSetupState();
    expect(failed).toMatchObject({ kind, reserved: true });
    expect(failed.reservedUnread).toBeUndefined();
    // Read again and refunded: nothing is reserved any more.
    down = false;
    state = 'refunded';
    const after = await readSetupState();
    expect([after.reserved, after.reservedUnread]).toEqual([undefined, undefined]);
    // Nothing was pending at the last read: one may have been made since, so a failed read leaves it open.
    down = true;
    expect(await readSetupState()).toMatchObject({ kind, reservedUnread: true });
  });
  // Billing reads the reservations in a walk of its own; what it saw end is over for this answer too.
  it.each(['reinstalled', 'expired'] as const)('%s: a reservation that another read saw refunded is not called pending when the next read fails', async (kind) => {
    boot({ realm: 'all' });
    let down = false;
    let state = 'pending';
    const id = (kind === 'expired' ? '4' : '5').repeat(24);
    const orders = reply(commerceRoutes.reservationsRoute, () => (down ? { status: 500, body: {} } : { status: 200, body: { data: [{ id, state }], total: 1, limit: 200, offset: 0 } }));
    installTransport(fixtureTransport([orders, ...setupFixtures(kind, { full: true })]));
    expect(await readSetupState()).toMatchObject({ kind, reserved: true });
    state = 'refunded';
    await walkReservations(capture());
    down = true;
    const after = await readSetupState();
    expect([after.kind, after.reserved, after.reservedUnread]).toEqual([kind, undefined, true]);
  });
  // The servers list has no row for a server somebody shares with the account, and a computer can be made on it.
  it.each([[true, 'room'], [false, 'none']] as const)('reinstalled, a shared server that takes computers (%s): room %s', async (shared_placement, room) => {
    boot({ realm: 'all' });
    const pool = 'b'.repeat(24);
    const server = { id: 'a'.repeat(24), name: 'Shared', rental_status: 'rented', is_ready: true, shared_placement };
    onFetch((c) => (isList(c) ? rows({ server_expired: true, status: 'host_reinstalled' }) : isGate(c) ? gate({ claim_blocked_reason: 'none' })
      : c.url.endsWith('/pools') ? gate([{ id: pool, server_count: 1 }]) : c.url.endsWith('/pools/' + pool) ? gate({ servers: [server] })
      : c.url.endsWith('/servers') ? gate([]) : noPaid(c)));
    expect(await readSetupState()).toMatchObject({ kind: 'reinstalled', room });
  });
  it('the older API: a reinstalled server is answered as before, whatever is reserved', async () => {
    boot({ realm: 'all' });
    installTransport(fixtureTransport([reservation('pending', '1'.repeat(24)), ...setupFixtures('reinstalled', { old: true })]));
    expect(await readSetupState()).toEqual({ kind: 'reinstalled', room: 'none' });
  });
  it('a replacement beside a held slice, in a realm while the account has no computer anywhere, says so', async () => {
    boot({ realm: R1 });
    installTransport(fixtureTransport(setupFixtures('replacing', { full: true, servers: 'slice' })));
    expect(await readSetupState()).toMatchObject({ kind: 'replacing', accountComputers: false });
  });
  it.each([
    [true, true, 'rented', 'empty'],
    [false, true, 'rented', 'unavailable'],
    [undefined, true, 'rented', 'unavailable'],
    [true, false, 'rented', 'unavailable'],
    [true, true, 'returned', 'unavailable'],
  ] as const)('checks shared placement %s, ready %s and rental %s independently of Free', async (shared_placement, is_ready, rental_status, kind) => {
    boot({ realm: 'all' });
    const pool = 'b'.repeat(24);
    const server = { id: 'a'.repeat(24), name: 'Shared', rental_status, is_ready, shared_placement };
    onFetch(c => isList(c) ? rows() : isGate(c) ? { status: 200, body: { statusCode: 200, message: 'Free-tier status retrieved', data: denied } }
      : c.url.endsWith('/pools') ? gate([{ id: pool, server_count: 1 }])
      : c.url.endsWith('/pools/' + pool) ? gate({ servers: [server] }) : noPaid(c));
    expect(await readSetupState()).toMatchObject(kind === 'empty' ? { kind, freeSetup: false } : { kind });
  });
  it.each([false, true])('keeps the base claim with a ready=%s slice', async is_ready => {
    boot({ realm: 'all' });
    const base = { ...denied, ...allowed, has_free_server: true, claim_blocked_reason: 'already_claimed' };
    const server = { id: 'a'.repeat(24), is_ready, computer_capacity: { used: 0, max: 1 } };
    onFetch(c => isList(c) ? rows() : isGate(c) ? { status: 200, body: { statusCode: 200, message: 'OK', data: base } }
      : c.url.endsWith('/servers') ? gate([{ status: 'active', is_free_tier: true, server }]) : noPaid(c));
    expect(await readSetupState()).toMatchObject(is_ready ? { kind: 'empty', claimed: true } : { kind: 'owned', preparing: true, claimed: true });
  });
  it.each(['held', 'active'])('routes a denied account with a lapsed %s subscription to its servers', async state => {
    boot({ realm: 'all' });
    const sub = { state, paid_through: '2020-01-01T00:00:00.000Z', active_operation_id: null };
    onFetch(c => isList(c) ? rows() : isGate(c) ? { status: 200, body: { statusCode: 200, message: 'OK', data: denied } }
      : c.url.includes('/subserver-subscriptions') ? { status: 200, body: { data: [sub], total: 1, limit: 200, offset: 0 } } : noPaid(c));
    expect(await readSetupState()).toMatchObject({ kind: 'owned' });
  });
  it.each([gate({ claim_blocked_reason: 'later_reason' }), { status: 503, body: {} }])('keeps a live rental usable when the status cannot be read', async answer => {
    boot({ realm: 'all' });
    onFetch(c => isList(c) ? rows() : isGate(c) ? answer : c.url.endsWith('/rentals')
      ? gate([{ status: 'active', is_free_tier: false }]) : noPaid(c));
    expect(await readSetupState()).toEqual({ kind: 'empty', freeSetup: false });
  });
  it('keeps the previous offer on an old server that ignores the opt-in query', async () => {
    boot({ realm: 'all' });
    installTransport(fixtureTransport(setupFixtures('empty', { old: true })));
    expect(await readSetupState()).toEqual({ kind: 'empty', freeSetup: true });
  });
  it('stops following a refunded reservation without granting capacity', async () => {
    boot({ realm: 'all' });
    let state = 'pending';
    const id = 'e'.repeat(24);
    onFetch(c => isList(c) ? rows() : isGate(c) ? { status: 200, body: { statusCode: 200, message: 'Free-tier status retrieved', data: denied } }
      : c.url.includes('/reservations?') ? { status: 200, body: { data: [{ id, state }], total: 1, limit: 200, offset: 0 } } : noPaid(c));
    expect(await readSetupState()).toMatchObject({ kind: 'paidReserved' });
    state = 'refunded';
    expect(await readSetupState()).toMatchObject({ kind: 'unavailable' });
  });
  // The list of computers cannot be read, the reservations can: a server that is paid and on its way is still said, so no
  // page offers a second one. `inRealm` answers the account-wide list, which is read in a named realm only.
  const listDown = (orders: () => { id: string; state: string }[], inRealm: Reply = { status: 500, body: {} }) =>
    onFetch(c => isList(c) ? (c.url.includes('include_expired') ? { status: 500, body: {} } : inRealm)
      : isGate(c) ? { status: 200, body: { statusCode: 200, message: 'Free-tier status retrieved', data: denied } }
      : c.url.includes('/reservations?') ? { status: 200, body: { data: orders(), total: orders().length, limit: 200, offset: 0 } } : noPaid(c));
  it.each([
    ['all realms', 'all', '6'.repeat(24), undefined, {}],
    ['a realm, the account-wide list refused too', R1, '7'.repeat(24), undefined, {}],
    ['a realm, no computer anywhere', R1, '8'.repeat(24), rows(), { accountComputers: false }],
  ] as const)('a pending reservation is said when the computers cannot be read: %s', async (_n, realm, id, inRealm, more) => {
    boot({ realm });
    listDown(() => [{ id, state: 'pending' }], inRealm);
    expect(await readSetupState()).toEqual({ kind: 'paidReserved', reserved: true, ...more });
  });
  it('a pending reservation says nothing over a failed read where the account has computers in another realm', async () => {
    boot({ realm: R1 });
    listDown(() => [{ id: '9'.repeat(24), state: 'pending' }], rows({}));
    await expect(readSetupState()).rejects.toMatchObject({ status: 500 });
  });
  it('reservations that are over do not stand in for the computers that cannot be read', async () => {
    boot({ realm: 'all' });
    listDown(() => [{ id: 'd'.repeat(24), state: 'fulfilled' }, { id: 'f'.repeat(24), state: 'refunded' }]);
    await expect(readSetupState()).rejects.toMatchObject({ status: 500 });
  });
  it('a reservation refunded since the last read no longer counts while the computers cannot be read', async () => {
    boot({ realm: 'all' });
    let state = 'pending';
    listDown(() => [{ id: '0'.repeat(24), state }]);
    expect(await readSetupState()).toMatchObject({ kind: 'paidReserved' });
    state = 'refunded';
    await expect(readSetupState()).rejects.toMatchObject({ status: 500 });
  });
  it('a reservation beside a server that takes computers is one more, not what the person waits for', async () => {
    boot({ realm: 'all' });
    const server = { id: 'a'.repeat(24), is_ready: true };
    let usable = true;
    onFetch(c => isList(c) ? rows() : isGate(c) ? { status: 200, body: { statusCode: 200, message: 'Free-tier status retrieved', data: denied } }
      : c.url.endsWith('/servers') ? gate(usable ? [{ status: 'active', is_free_tier: false, server }] : [])
      : c.url.includes('/reservations?') ? { status: 200, body: { data: [{ id: 'e'.repeat(24), state: 'pending' }], total: 1, limit: 200, offset: 0 } } : noPaid(c));
    expect(await readSetupState()).toMatchObject({ kind: 'empty', reserved: true, reservedMore: true });
    usable = false;
    const waits = await readSetupState();
    expect(waits).toMatchObject({ kind: 'paidReserved', reserved: true });
    expect(waits.reservedMore).toBeUndefined();
  });
  it('keeps the receipt for an invite that committed before the decision changed', () => {
    const data = { unlocked: true, required: true, claim_blocked_reason: 'not_available', free_server_waiting: false, server: null, project: null, computer: null };
    const receipt = { statusCode: 200, message: 'Invite code redeemed. The Free plan isn’t available right now.', data };
    expect(redeemedWithoutServer(receipt)).toBe(true);
    expect(redeemedWithoutServer({ ...receipt, statusCode: 403 })).toBe(false);
    expect(redeemedWithoutServer({ ...receipt, data: { ...data, unlocked: false } })).toBe(false);
  });
  it('distinguishes policy from other refusals', () => {
    expect(policyChanged({ status: 403, code: 'FREE_TIER_NOT_ELIGIBLE' })).toBe(true);
    expect(policyChanged({ status: 403, code: 'INSUFFICIENT_PERMISSIONS' })).toBe(false);
    expect(policyChanged({ status: 409, code: 'FREE_TIER_NOT_ELIGIBLE' })).toBe(false);
  });
});
