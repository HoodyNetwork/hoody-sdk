// device.ts and maintenance: a 503 API_MAINTENANCE goes through the maintenance trigger (one status read, none while
// the card shows: its own poll reads then), never a status read per refused poll. Refused at /device/code it is
// 'refused' (Hoody did not start a sign-in now), never 'off', whose band would stay after the lift.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { maintenanceState, resetMaintenanceForTests, setMaintenanceForTests } from '@core/maintenance';
import { installTransport } from '@core/transport';
import { startDeviceSignIn, type DeviceDeps, type DeviceState } from './device';

const ORIGIN = 'https://cloud.test';
const CODE = 'c'.repeat(64);
const MAINT = { status: 503, body: { statusCode: 503, error: 'API_MAINTENANCE', message: 'Hoody is under maintenance.', data: { reason: null, retry_after_seconds: 60 } } };
const started = { status: 200, body: { statusCode: 200, data: { device_code: CODE, user_code: 'BCDF-GHJK', interval: 5, expires_in: 900 } } };
const tokens = { status: 200, body: { statusCode: 200, data: { token: 'a.b.c', refreshToken: 'd.e.f', expires_at: 'x' } } };
type Reply = { status: number; body?: unknown };

// The status read (served mode, this page's origin): counted; ON unless told otherwise.
const realFetch = globalThis.fetch;
let statusOn = true;
const statusReads = vi.fn(async () => new Response(JSON.stringify({ statusCode: 200, data: { maintenance: statusOn, reason: null } }), { status: 200, headers: { 'content-type': 'application/json' } }));

function run(replies: Reply[]) {
  const calls: string[] = [];
  let clock = 1_000_000;
  const deps: DeviceDeps = {
    fetch: (async (url: string) => {
      calls.push(url);
      const r = replies.shift() ?? { status: 400, body: { data: { error: 'authorization_pending' } } };
      return new Response(JSON.stringify(r.body ?? {}), { status: r.status });
    }) as typeof fetch,
    now: () => clock,
    sleep: async (ms) => { clock += ms; await Promise.resolve(); },
    random: (n) => new Uint8Array(n).fill(7),
    sha256: async () => new Uint8Array(32).fill(9).buffer,
    store: () => true,
    origin: () => ORIGIN,
    framed: () => false,
    dropOwn: () => {},
  };
  const states: DeviceState[] = [];
  return { run: startDeviceSignIn((s) => states.push(s), deps), calls, states };
}

beforeEach(() => {
  resetMaintenanceForTests();
  statusOn = true;
  statusReads.mockClear();
  globalThis.fetch = statusReads as unknown as typeof fetch;
  installTransport(null);
});
afterEach(() => {
  globalThis.fetch = realFetch;
  installTransport(null);
  resetMaintenanceForTests();
});

describe('device sign-in under maintenance', () => {
  it('a start refused for maintenance is "refused", not "off"; it reads the status once', async () => {
    const h = run([MAINT]);
    expect(await h.run.done).toEqual({ kind: 'failed', why: 'refused' });
    await vi.waitFor(() => { expect(maintenanceState().on).toBe(true); });
    expect(statusReads).toHaveBeenCalledTimes(1);
  });

  it('control: a plain 503 at the start is still "off", and reads no status here', async () => {
    const h = run([{ status: 503, body: { error: 'SERVICE_UNAVAILABLE' } }]);
    expect(await h.run.done).toEqual({ kind: 'failed', why: 'off' });
    expect(statusReads).not.toHaveBeenCalled();
  });

  it('polls refused for maintenance while the card shows read no status each time', async () => {
    setMaintenanceForTests({ on: true });
    const h = run([started, MAINT, MAINT, MAINT, MAINT, tokens]);
    expect(await h.run.done).toEqual({ kind: 'signed-in' });
    expect(h.calls).toHaveLength(6);
    expect(statusReads).not.toHaveBeenCalled();
  });

  it('polls refused for maintenance before the card shows: one read, then none (the card shows)', async () => {
    const h = run([started, MAINT, MAINT, MAINT, tokens]);
    expect(await h.run.done).toEqual({ kind: 'signed-in' });
    await vi.waitFor(() => { expect(maintenanceState().on).toBe(true); });
    expect(statusReads).toHaveBeenCalledTimes(1);
  });
});
