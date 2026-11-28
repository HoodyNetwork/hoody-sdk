// core-boot.ts and maintenance (the live boot, bootLiveCore): the status is read once at boot; a boot whose identity
// read was refused with 503 API_MAINTENANCE waits for that read and, when it says ON, is 'maintenance' (main.tsx draws
// the panel alone). A lift (ON to OFF) reloads a page whose boot reached no identity; after a boot that did, nothing
// reloads (the panel just goes away). Driven over the core test harness (real shared.js, a fetch stub).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setMaintenanceHandler } from '@core/api';
import { maintenanceState, resetMaintenanceForTests } from '@core/maintenance';
import { resetToken } from '@core/token';
import { setIdentity } from '@core/ctx';
import { boot, calls, onFetch, R1, settle, UID, type Call, type Reply } from '../core/test/env';
import { bootLiveCore } from './core-boot';

const MAINT: Reply = { status: 503, body: { statusCode: 503, error: 'API_MAINTENANCE', message: 'Hoody is under maintenance.', data: { reason: null, retry_after_seconds: 60 } } };
const isStatus = (c: Call): boolean => c.url.endsWith('/api/v1/status');
const isMe = (c: Call): boolean => c.url.includes('/users/auth/me');
const status = (on: boolean): Reply => ({ status: 200, body: { statusCode: 200, data: { maintenance: on, reason: null } } });
const ME: Reply = { status: 200, body: { data: { id: UID, username: 'ada', email: 'ada@example.test' } } };

afterEach(() => {
  setMaintenanceHandler(null);
  resetMaintenanceForTests();
});

describe('bootLiveCore and maintenance', () => {
  it('identity refused for maintenance, status ON: the boot is "maintenance"; the lift reloads the page', async () => {
    boot({ realm: R1, identity: false });
    resetMaintenanceForTests();
    let on = true;
    onFetch((c) => (isStatus(c) ? status(on) : isMe(c) ? MAINT : { status: 200, body: { data: {} } }));
    const reload = vi.fn();
    expect(await bootLiveCore(reload)).toBe('maintenance');
    expect(maintenanceState().on).toBe(true);
    // The boot's own read and the one it awaited after the refusal: one read in flight at a time.
    expect(calls.filter(isStatus).length).toBeGreaterThanOrEqual(1);
    expect(calls.filter(isStatus).length).toBeLessThanOrEqual(2);
    // Nothing but the identity read and the status went out (no shell behind the panel).
    expect(calls.filter((c) => !isStatus(c) && !isMe(c))).toEqual([]);
    on = false;
    const { checkMaintenance } = await import('@core/maintenance');
    await checkMaintenance();
    expect(maintenanceState().on).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('identity refused for maintenance, status OFF: the boot renders as before (its failed panel), no reload', async () => {
    boot({ realm: R1, identity: false });
    resetMaintenanceForTests();
    onFetch((c) => (isStatus(c) ? status(false) : isMe(c) ? MAINT : { status: 200, body: { data: {} } }));
    const reload = vi.fn();
    expect(await bootLiveCore(reload)).toBe('render');
    expect(maintenanceState().on).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it('a boot that reached an identity: maintenance ON later, then the lift: no reload', async () => {
    boot({ realm: R1, identity: false });
    resetMaintenanceForTests();
    let on = false;
    onFetch((c) => (isStatus(c) ? status(on) : isMe(c) ? ME : { status: 200, body: { data: {} } }));
    const reload = vi.fn();
    expect(await bootLiveCore(reload)).toBe('render');
    await settle(10);
    on = true;
    const { checkMaintenance } = await import('@core/maintenance');
    await checkMaintenance();
    expect(maintenanceState().on).toBe(true);
    on = false;
    await checkMaintenance();
    expect(maintenanceState().on).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it('the boot reads the status once without waiting for it; a 503 of the API reads it (the handler is wired)', async () => {
    boot({ realm: R1, identity: false });
    resetMaintenanceForTests();
    let closed = false;
    onFetch((c) => (isStatus(c) ? status(false) : isMe(c) ? ME : closed ? MAINT : { status: 200, body: { data: {} } }));
    await bootLiveCore(vi.fn());
    await settle(10);
    const before = calls.filter(isStatus).length;
    expect(before).toBe(1);
    const { api } = await import('@core/api');
    const { defineRoute } = await import('@core/routes');
    closed = true;
    await api(defineRoute({ method: 'GET', path: '/projects', scope: 'base' })).catch(() => {});
    await settle(10);
    expect(calls.filter(isStatus).length).toBe(before + 1);
  });

  it('token session, its key check refused for maintenance, status ON: the boot is "maintenance", the record kept, the lift reloads', async () => {
    const rec = JSON.stringify({ v: 1, token: 'hdy_' + 'a'.repeat(24) + '_' + 'b'.repeat(48), realm: R1, sid: 'tsid000000000001', at: 1, owner: { id: UID, username: 'owner' } });
    boot({ signedIn: false, identity: false, storage: { hub_token_session_v1: rec } });
    resetToken();
    setIdentity({ id: UID, banned: false });
    resetMaintenanceForTests();
    let on = true;
    onFetch((c) => (isStatus(c) ? status(on) : MAINT));
    const reload = vi.fn();
    expect(await bootLiveCore(reload)).toBe('maintenance');
    expect(calls.some((c) => c.url.includes('/auth/tokens/me'))).toBe(true);
    expect(maintenanceState().on).toBe(true);
    // Nothing but the key check and the status went out (no shell behind the panel).
    expect(calls.filter((c) => !isStatus(c) && !c.url.includes('/auth/tokens/me'))).toEqual([]);
    expect(localStorage.getItem('hub_token_session_v1')).toBe(rec);
    on = false;
    const { checkMaintenance } = await import('@core/maintenance');
    await checkMaintenance();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('token session offline for another reason (no status read running): renders at once, no read of its own', async () => {
    const rec = JSON.stringify({ v: 1, token: 'hdy_' + 'a'.repeat(24) + '_' + 'b'.repeat(48), realm: R1, sid: 'tsid000000000001', at: 1, owner: { id: UID, username: 'owner' } });
    boot({ signedIn: false, identity: false, storage: { hub_token_session_v1: rec } });
    resetToken();
    setIdentity({ id: UID, banned: false });
    resetMaintenanceForTests();
    onFetch((c) => (isStatus(c) ? status(false) : { status: 502, body: {} }));
    const reload = vi.fn();
    expect(await bootLiveCore(reload)).toBe('render');
    // Only the boot's own (unawaited) status read: the offline boot started none.
    expect(calls.filter(isStatus)).toHaveLength(1);
    expect(maintenanceState().on).toBe(false);
  });
});
