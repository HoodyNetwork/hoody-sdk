// api.ts and the Hoody API's maintenance answer (503 API_MAINTENANCE): its gate refuses before any handler runs, so a
// sent change answered so was not applied (a definite refusal, never "may have gone through"); every 503 of the base
// and realm scopes reads the status (setMaintenanceHandler); kit and agent scopes never do. The session refresh keeps
// the code (shared.js), so a call whose refresh met maintenance says so too, sent or not.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, noteHoodyRefusal, onPending, outcomeOf, setMaintenanceHandler, type HubError, type PendingNotice } from './api';
import { requestPasswordReset, resendVerification } from './account-mail';
import { onRealmNotice, switchTo, type RealmNotice } from './realm';
import { errorInfo } from './errors';
import { bootLive, initLive } from './lifecycle';
import { maintenanceState, maintenanceTrigger, resetMaintenanceForTests } from './maintenance';
import { defineRoute } from './routes';
import { setIdentity } from './ctx';
import { boot, calls, onFetch, R1, R2, settle, UID, type Call, type Reply } from './test/env';
import { resetToken } from './token';

const startComputer = defineRoute({ method: 'POST', path: '/computers/:id/start', scope: 'realm', body: [] });
const listProjects = defineRoute({ method: 'GET', path: '/projects', scope: 'base' });
const mintKey = defineRoute({ method: 'POST', path: '/auth/tokens', scope: 'base', body: ['name'], secret: true, codes: ['NAME_TAKEN'] });
const agentBots = defineRoute({ method: 'GET', path: '/bots', scope: 'agent' });
const restoreSnap = defineRoute({ method: 'PATCH', path: '/computers/:id/snapshots/:name', scope: 'realm', body: [], refuses: ['SNAPSHOT_INVENTORY_UNAVAILABLE'] });

const MAINT: Reply = { status: 503, body: { statusCode: 503, error: 'API_MAINTENANCE', message: 'Hoody is under maintenance. Please try again later.', data: { reason: null, retry_after_seconds: 60 } }, headers: { 'retry-after': '60' } };
const isRefresh = (c: Call): boolean => c.url.includes('/users/auth/refresh');
const isStatus = (c: Call): boolean => c.url.endsWith('/api/v1/status');
const STATUS_ON: Reply = { status: 200, body: { statusCode: 200, data: { maintenance: true, reason: null } } };
const outcome = (p: Promise<unknown>): Promise<HubError> => p.then(() => ({}) as HubError, (e: HubError) => e);

let notices: PendingNotice[] = [];
let offPending: () => void = () => {};
const handler = vi.fn<(kind: 'maintenance' | 'unavailable') => void>();
beforeEach(() => {
  offPending();
  notices = [];
  offPending = onPending((n) => notices.push(n));
  handler.mockReset();
  setMaintenanceHandler(handler);
  resetMaintenanceForTests();
});
afterEach(() => {
  setMaintenanceHandler(null);
  resetMaintenanceForTests();
});

describe('a sent change answered 503 API_MAINTENANCE', () => {
  it('is a definite refusal: not pending, no pending notice, notApplied, the handler once per answer', async () => {
    boot({ realm: R1 });
    onFetch(() => MAINT);
    const e = await outcome(api(startComputer, { params: { id: 'c1' } }));
    expect(e).toMatchObject({ status: 503, code: 'API_MAINTENANCE', notApplied: true });
    expect(e.pending).not.toBe(true);
    expect(outcomeOf(e, true)).not.toBe('pending');
    await settle(700);
    expect(notices).toEqual([]);
    expect(handler.mock.calls).toEqual([['maintenance']]);
    expect(errorInfo(e).outcome).toBe('failed');
    await outcome(api(startComputer, { params: { id: 'c1' } }));
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('a plain 503, and a 503 with another code, stay pending (the handler still reads the status)', async () => {
    boot({ realm: R1 });
    onFetch(() => ({ status: 503, body: { error: 'SERVICE_UNAVAILABLE' } }));
    const a = await outcome(api(startComputer, { params: { id: 'c1' } }));
    expect(a).toMatchObject({ kind: 'pending', pending: true });
    onFetch(() => ({ status: 503, body: { statusCode: 503, message: 'Service Unavailable' } }));
    const b = await outcome(api(startComputer, { params: { id: 'c2' } }));
    expect(b).toMatchObject({ kind: 'pending', pending: true });
    expect(handler.mock.calls).toEqual([['unavailable'], ['unavailable']]);
  });

  it("a Hoody API change route's refuses code is a definite refusal, a 503 included; another 503 there stays pending", async () => {
    boot({ realm: R1 });
    onFetch(() => ({ status: 503, body: { statusCode: 503, error: 'SNAPSHOT_INVENTORY_UNAVAILABLE', message: 'No changes were made.' } }));
    const e = await outcome(api(restoreSnap, { params: { id: 'c1', name: 's' } }));
    expect(e).toMatchObject({ status: 503, code: 'SNAPSHOT_INVENTORY_UNAVAILABLE', notApplied: true });
    expect(e.pending).not.toBe(true);
    expect(errorInfo(e).outcome).toBe('failed');
    await settle(700);
    expect(notices).toEqual([]);
    // The same code on a route that does not declare it, and another 503 on the route that does: may have applied.
    const other = await outcome(api(startComputer, { params: { id: 'c1' } }));
    expect(other).toMatchObject({ kind: 'pending', pending: true });
    onFetch(() => ({ status: 503, body: { error: 'SERVICE_UNAVAILABLE' } }));
    expect(await outcome(api(restoreSnap, { params: { id: 'c1', name: 's' } }))).toMatchObject({ kind: 'pending', pending: true });
  });

  it('a read answered 503 API_MAINTENANCE calls the handler too', async () => {
    boot({ realm: R1 });
    onFetch(() => MAINT);
    const e = await outcome(api(listProjects));
    expect(e).toMatchObject({ status: 503, code: 'API_MAINTENANCE' });
    expect(handler.mock.calls).toEqual([['maintenance']]);
  });

  it('a secret route keeps the code and notApplied (its scrub drops other codes)', async () => {
    boot({ realm: R1 });
    onFetch(() => MAINT);
    const e = await outcome(api(mintKey, { body: { name: 'k' } }));
    expect(e).toMatchObject({ status: 503, code: 'API_MAINTENANCE', notApplied: true });
    expect(e.pending).not.toBe(true);
    expect(errorInfo(e).code).toBe('API_MAINTENANCE');
    expect(handler.mock.calls).toEqual([['maintenance']]);
    // Control: another 503 code on the same route is scrubbed (secret routes keep listed codes only).
    onFetch(() => ({ status: 503, body: { error: 'SERVICE_UNAVAILABLE' } }));
    const other = await outcome(api(mintKey, { body: { name: 'k' } }));
    expect(other.code ?? null).toBeNull();
  });
});

describe('kit and agent scopes never call it', () => {
  it('an agent answer 503 API_MAINTENANCE is not the Hoody API\'s', async () => {
    boot({ realm: R1 });
    onFetch(() => MAINT);
    await outcome(api(agentBots));
    expect(calls.length).toBeGreaterThan(0);
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('the session refresh met maintenance (shared.js keeps the code)', () => {
  it('reactive: 401, then the refresh answered 503 API_MAINTENANCE: not retried, not pending, the handler', async () => {
    boot({ realm: R1 });
    onFetch((c) => (isRefresh(c) ? MAINT : { status: 401, body: { statusCode: 401, error: 'UNAUTHORIZED' } }));
    const e = await outcome(api(startComputer, { params: { id: 'c1' } }));
    expect(calls.filter(isRefresh)).toHaveLength(1);
    expect(e).toMatchObject({ status: 503, code: 'API_MAINTENANCE', notApplied: true });
    expect(e.pending).not.toBe(true);
    await settle(700);
    expect(notices).toEqual([]);
    expect(handler.mock.calls).toEqual([['maintenance']]);
    // The session is kept: maintenance says nothing about it.
    expect(localStorage.getItem('refresh_token')).not.toBeNull();
    expect(localStorage.getItem('access_token')).not.toBeNull();
  });

  it('proactive: the token near expiry, its refresh answered 503 API_MAINTENANCE: the call is unsent, the handler, its words', async () => {
    boot({ realm: R1 });
    localStorage.setItem('access_token_expires_at', new Date(Date.now() + 1000).toISOString());
    onFetch((c) => (isRefresh(c) ? MAINT : { status: 200, body: { data: {} } }));
    const e = await outcome(api(startComputer, { params: { id: 'c1' } }));
    expect(calls.filter((c) => !isRefresh(c))).toEqual([]);
    expect(calls.filter(isRefresh)).toHaveLength(1);
    expect(e).toMatchObject({ code: 'API_MAINTENANCE', notSent: true });
    expect(e.pending).not.toBe(true);
    expect(errorInfo(e).outcome).toBe('not_sent');
    expect(handler.mock.calls).toEqual([['maintenance']]);
    expect(localStorage.getItem('refresh_token')).not.toBeNull();
  });

  it('control: a refresh answered a plain 503 still reads REFRESH_UNAVAILABLE', async () => {
    boot({ realm: R1 });
    localStorage.setItem('access_token_expires_at', new Date(Date.now() + 1000).toISOString());
    onFetch((c) => (isRefresh(c) ? { status: 503, body: { error: 'SERVICE_UNAVAILABLE' } } : { status: 200, body: { data: {} } }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const p = outcome(api(listProjects));
      await vi.advanceTimersByTimeAsync(25_000);
      const e = await p;
      expect(e.code).toBe('REFRESH_UNAVAILABLE');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the handler wired to the status read (core-boot\'s wiring)', () => {
  it('a 503 API_MAINTENANCE reads the status, and ON shows the state', async () => {
    boot({ realm: R1 });
    setMaintenanceHandler(maintenanceTrigger);
    onFetch((c) => (isStatus(c) ? STATUS_ON : MAINT));
    await outcome(api(startComputer, { params: { id: 'c1' } }));
    await settle(20);
    expect(calls.filter(isStatus)).toHaveLength(1);
    expect(maintenanceState().on).toBe(true);
  });

  it('a 503 API_MAINTENANCE whose status read says OFF shows nothing', async () => {
    boot({ realm: R1 });
    setMaintenanceHandler(maintenanceTrigger);
    onFetch((c) => (isStatus(c) ? { status: 200, body: { data: { maintenance: false, reason: null } } } : MAINT));
    await outcome(api(startComputer, { params: { id: 'c1' } }));
    await settle(20);
    expect(maintenanceState().on).toBe(false);
  });
});

describe('token session: the key\'s check answered 503 API_MAINTENANCE', () => {
  it('reads the status through the web Hub\'s handler (the panel shows); the session is kept', async () => {
    const rec = JSON.stringify({ v: 1, token: 'hdy_' + 'a'.repeat(24) + '_' + 'b'.repeat(48), realm: R1, sid: 'tsid000000000001', at: 1, owner: { id: UID, username: 'owner' } });
    boot({ signedIn: false, identity: false, storage: { hub_token_session_v1: rec } });
    resetToken();
    setIdentity({ id: UID, banned: false });
    onFetch((c) => (isStatus(c) ? STATUS_ON : MAINT));
    initLive();
    setMaintenanceHandler(maintenanceTrigger);
    void bootLive();
    await settle(50);
    expect(calls.some((c) => c.url.includes('/auth/tokens/me'))).toBe(true);
    expect(calls.filter(isStatus)).toHaveLength(1);
    expect(maintenanceState().on).toBe(true);
    expect(localStorage.getItem('hub_token_session_v1')).toBe(rec);
  });

  it('without the handler (the terminal Hub) no status read goes out', async () => {
    const rec = JSON.stringify({ v: 1, token: 'hdy_' + 'a'.repeat(24) + '_' + 'b'.repeat(48), realm: R1, sid: 'tsid000000000001', at: 1, owner: { id: UID, username: 'owner' } });
    boot({ signedIn: false, identity: false, storage: { hub_token_session_v1: rec } });
    resetToken();
    setIdentity({ id: UID, banned: false });
    onFetch((c) => (isStatus(c) ? STATUS_ON : MAINT));
    initLive();
    setMaintenanceHandler(null);
    void bootLive();
    await settle(50);
    expect(calls.some((c) => c.url.includes('/auth/tokens/me'))).toBe(true);
    expect(calls.filter(isStatus)).toEqual([]);
    expect(maintenanceState().on).toBe(false);
  });
});

describe('callers that bypass api(): noteHoodyRefusal', () => {
  it('forwards a 503 to the handler as api() does; anything else, or no handler, does nothing', () => {
    const h = vi.fn();
    setMaintenanceHandler(h);
    noteHoodyRefusal({ status: 503, code: 'API_MAINTENANCE' });
    noteHoodyRefusal({ status: 503, code: 'SERVICE_UNAVAILABLE' });
    noteHoodyRefusal({ status: 500, code: 'API_MAINTENANCE' });
    noteHoodyRefusal(null);
    noteHoodyRefusal('API_MAINTENANCE');
    expect(h.mock.calls).toEqual([['maintenance'], ['unavailable']]);
    setMaintenanceHandler(null);
    expect(() => { noteHoodyRefusal({ status: 503, code: 'API_MAINTENANCE' }); }).not.toThrow();
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('a realm switch whose probe is refused for maintenance reads the status (and still says the switch failed)', async () => {
    boot({ realm: R1 });
    setMaintenanceHandler(maintenanceTrigger);
    const seen: RealmNotice[] = [];
    onRealmNotice((n) => { if (n.kind !== 'look') seen.push(n); });
    onFetch((c) => (isStatus(c) ? STATUS_ON : MAINT));
    expect(await switchTo(R2)).toBe(false);
    await settle(20);
    expect(calls.filter(isStatus)).toHaveLength(1);
    expect(maintenanceState().on).toBe(true);
    expect(seen).toEqual([{ kind: 'switch-failed', target: R2, current: R1 }]);
  });

  it('the account mails (reset, verification) refused for maintenance read the status', async () => {
    const h = vi.fn();
    setMaintenanceHandler(h);
    const refuse = () => Promise.reject(Object.assign(new Error('x'), { status: 503, code: 'API_MAINTENANCE' }));
    expect(await requestPasswordReset('a@b.co', refuse, () => '')).toEqual({ kind: 'refused', why: 'unavailable' });
    expect(await resendVerification('a@b.co', refuse, () => '')).toEqual({ kind: 'refused', why: 'unavailable' });
    expect(h.mock.calls).toEqual([['maintenance'], ['maintenance']]);
  });
});
