// A sign-in way answered 503 API_MAINTENANCE reads the Hoody's status (core/maintenance.ts): password sign-in, sign-up,
// the email requests (signin.ts), the device flow (standalone/device.ts) and the access key's check (standalone/token.ts).
// The answer itself sets nothing; the status read decides the maintenance card. Any other 503 reads nothing here.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { errorFor } from '../standalone/token';
import { startDeviceSignIn, type DeviceDeps } from '../standalone/device';
import { maintenanceState, resetMaintenanceForTests } from './maintenance';
import { passwordSignIn, requestPasswordReset, startSignup, type SignInDeps } from './signin';
import { installTransport } from './transport';

const MAINT = { status: 503, code: 'API_MAINTENANCE', data: { reason: null, retry_after_seconds: 60 } };
const PLAIN = { status: 503, code: 'SERVICE_UNAVAILABLE' };

// The status read (served mode: GET /api/v1/status on this page's origin) over a fetch stub that says ON.
const realFetch = globalThis.fetch;
const statusReads = vi.fn(async () => new Response(JSON.stringify({ statusCode: 200, data: { maintenance: true, reason: null } }), { status: 200, headers: { 'content-type': 'application/json' } }));
beforeEach(() => {
  resetMaintenanceForTests();
  installTransport(null);
  document.documentElement.removeAttribute('data-hub-standalone');
  statusReads.mockClear();
  globalThis.fetch = statusReads as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  resetMaintenanceForTests();
});
const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); await new Promise((r) => setTimeout(r, 0)); };

const deps = (reject: unknown): SignInDeps => ({
  call: async () => { throw reject; },
  origin: () => 'https://example.test',
  store: () => true,
  stored: () => 'none',
  rev: () => 'rev0',
  sleep: async () => {},
  now: () => 0,
});

describe('signin.ts', () => {
  it('password sign-in: refused unavailable, and the status is read (ON shows)', async () => {
    expect(await passwordSignIn('me@example.test', 'pw', deps(MAINT))).toEqual({ kind: 'refused', why: 'unavailable' });
    await settle();
    expect(statusReads).toHaveBeenCalledTimes(1);
    expect(maintenanceState().on).toBe(true);
  });

  it('a plain 503 reads nothing', async () => {
    expect(await passwordSignIn('me@example.test', 'pw', deps(PLAIN))).toEqual({ kind: 'refused', why: 'unavailable' });
    await settle();
    expect(statusReads).not.toHaveBeenCalled();
  });

  it('sign-up and the password-reset request read it too', async () => {
    const states: unknown[] = [];
    await startSignup({ email: 'me@example.test', password: 'pw' }, (s) => states.push(s), deps(MAINT)).done;
    await settle();
    expect(statusReads).toHaveBeenCalledTimes(1);
    resetMaintenanceForTests();
    await requestPasswordReset('me@example.test', deps(MAINT));
    await settle();
    expect(statusReads).toHaveBeenCalledTimes(2);
  });
});

describe('standalone sign-in ways', () => {
  it('the device flow\'s start answered 503 API_MAINTENANCE: the status is read', async () => {
    const d: DeviceDeps = {
      fetch: (async () => new Response(JSON.stringify({ statusCode: 503, error: 'API_MAINTENANCE', data: { reason: null, retry_after_seconds: 60 } }), { status: 503 })) as unknown as typeof fetch,
      now: () => 0,
      sleep: async () => {},
      random: (n) => new Uint8Array(n),
      sha256: async () => new ArrayBuffer(32),
      store: () => true,
      origin: () => 'https://example.test',
      framed: () => false,
      dropOwn: () => {},
    };
    const run = startDeviceSignIn(() => {}, d);
    // Not 'off' (its band would stay after the lift): Hoody did not start a sign-in now.
    expect(await run.done).toEqual({ kind: 'failed', why: 'refused' });
    await settle();
    expect(statusReads).toHaveBeenCalledTimes(1);
  });

  it('the access key\'s check answered 503 API_MAINTENANCE: the status is read; the shown error is unchanged', async () => {
    expect(errorFor(MAINT)).toEqual({ key: 'offline' });
    await settle();
    expect(statusReads).toHaveBeenCalledTimes(1);
    statusReads.mockClear();
    resetMaintenanceForTests();
    expect(errorFor(PLAIN)).toEqual({ key: 'offline' });
    await settle();
    expect(statusReads).not.toHaveBeenCalled();
  });
});
