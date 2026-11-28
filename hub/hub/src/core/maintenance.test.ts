// core/maintenance.ts: the maintenance state's one source (the status read), its poll and its lift latch.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiStatusRead } from './origin';
import { installTransport } from './transport';

// The test setup loads core before this file's own imports, so a module mock of origin.ts would not reach
// maintenance.ts: the real readApiStatus runs (served mode: GET /api/v1/status on this page's origin) over a fetch
// stub that answers what `m.read` says.
// A failed read is a 500 (no answer); MISSING is an older Hoody's 404 (no status route).
const m = { read: vi.fn<(origin: string) => Promise<ApiStatusRead | 'missing'>>() };
const realFetch = globalThis.fetch;
const fetchStub = vi.fn(async (url: string, init?: RequestInit) => {
  // As a real fetch, the request's signal (the read's own deadline) ends a hanging answer.
  const sig = init?.signal;
  const r = await Promise.race([m.read(String(url)), new Promise<never>((_, rej) => {
    if (sig) sig.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')), { once: true });
  })]);
  if (r === 'missing') return new Response('{"statusCode":404,"error":"NOT_FOUND"}', { status: 404, headers: { 'content-type': 'application/json' } });
  if (!r.ok) return new Response('{"statusCode":500}', { status: 500, headers: { 'content-type': 'application/json' } });
  return new Response(JSON.stringify({ statusCode: 200, data: { maintenance: r.maintenance, reason: r.reason } }), { status: 200, headers: { 'content-type': 'application/json' } });
});

import {
  checkMaintenance, maintenanceError, maintenanceState, maintenanceTrigger, MAINTENANCE_JITTER_MS, MAINTENANCE_POLL_MS,
  onMaintenance, resetMaintenanceForTests, setMaintenanceLift,
} from './maintenance';

const ON = (reason: string | null = null): ApiStatusRead => ({ ok: true, maintenance: true, reason });
const OFF: ApiStatusRead = { ok: true, maintenance: false, reason: null };
const FAILED: ApiStatusRead = { ok: false };
const MISSING = 'missing' as const;
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

beforeEach(() => {
  vi.useFakeTimers();
  resetMaintenanceForTests();
  m.read.mockReset();
  fetchStub.mockClear();
  globalThis.fetch = fetchStub as unknown as typeof fetch;
  installTransport(null);
  document.documentElement.removeAttribute('data-hub-standalone');
});
afterEach(() => {
  globalThis.fetch = realFetch;
  installTransport(null);
  document.documentElement.removeAttribute('data-hub-standalone');
  resetMaintenanceForTests();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('maintenanceError', () => {
  it('is a 503 with the code API_MAINTENANCE, both', () => {
    expect(maintenanceError({ status: 503, code: 'API_MAINTENANCE' })).toBe(true);
    expect(maintenanceError({ status: 503 })).toBe(false);
    expect(maintenanceError({ status: 503, code: 'SERVICE_UNAVAILABLE' })).toBe(false);
    expect(maintenanceError({ status: 500, code: 'API_MAINTENANCE' })).toBe(false);
    expect(maintenanceError(null)).toBe(false);
    expect(maintenanceError('API_MAINTENANCE')).toBe(false);
  });
});

describe('the boot read', () => {
  it('ON shows the state with its reason; OFF and a failed read show nothing', async () => {
    m.read.mockResolvedValueOnce(ON('Upgrade'));
    expect(await checkMaintenance()).toEqual({ on: true, reason: 'Upgrade' });
    expect(maintenanceState()).toEqual({ on: true, reason: 'Upgrade' });
    resetMaintenanceForTests();
    m.read.mockResolvedValueOnce(OFF);
    expect(await checkMaintenance()).toEqual({ on: false, reason: null });
    resetMaintenanceForTests();
    m.read.mockResolvedValueOnce(FAILED);
    expect(await checkMaintenance()).toEqual({ on: false, reason: null });
    expect(m.read).toHaveBeenCalledWith('/api/v1/status');
  });

  it('fixtures mode never reads', async () => {
    installTransport({ fixture: true } as never);
    m.read.mockResolvedValue(ON());
    expect(await checkMaintenance()).toEqual({ on: false, reason: null });
    maintenanceTrigger('maintenance');
    await flush();
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it('a read that throws changes nothing', async () => {
    m.read.mockRejectedValueOnce(new Error('boom'));
    expect(await checkMaintenance()).toEqual({ on: false, reason: null });
  });
});

describe('one read in flight', () => {
  it('callers during a read share it', async () => {
    let done!: (r: ApiStatusRead) => void;
    m.read.mockReturnValueOnce(new Promise((r) => { done = r; }));
    const a = checkMaintenance();
    const b = checkMaintenance();
    maintenanceTrigger('maintenance');
    maintenanceTrigger('unavailable');
    expect(m.read).toHaveBeenCalledTimes(1);
    done(ON());
    expect(await a).toEqual({ on: true, reason: null });
    expect(await b).toEqual({ on: true, reason: null });
  });
});

describe('the poll', () => {
  it('runs only while ON: every 30 s plus up to 5 s; OFF stops it', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    m.read.mockResolvedValue(ON());
    await checkMaintenance();
    expect(m.read).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(MAINTENANCE_POLL_MS - 1);
    expect(m.read).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(m.read).toHaveBeenCalledTimes(2);
    m.read.mockResolvedValue(OFF);
    await vi.advanceTimersByTimeAsync(MAINTENANCE_POLL_MS);
    expect(m.read).toHaveBeenCalledTimes(3);
    expect(maintenanceState().on).toBe(false);
    await vi.advanceTimersByTimeAsync(10 * MAINTENANCE_POLL_MS);
    expect(m.read).toHaveBeenCalledTimes(3);
  });

  it('never polls while OFF', async () => {
    m.read.mockResolvedValue(OFF);
    await checkMaintenance();
    await vi.advanceTimersByTimeAsync(10 * MAINTENANCE_POLL_MS);
    expect(m.read).toHaveBeenCalledTimes(1);
  });

  it('jitter: the wait is between 30 s and 35 s', async () => {
    m.read.mockResolvedValue(ON());
    const seen: number[] = [];
    const real = globalThis.setTimeout;
    const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => { seen.push(ms ?? 0); return real(fn, ms); }) as typeof setTimeout);
    for (const r of [0, 0.5, 0.999999]) {
      vi.spyOn(Math, 'random').mockReturnValue(r);
      resetMaintenanceForTests();
      seen.length = 0;
      await checkMaintenance();
      // The status read's own 8 s deadline is a timer too: only the poll's wait is looked at.
      const waits = seen.filter((ms) => ms !== 8000);
      seen.splice(0, seen.length, ...waits);
      expect(seen.length).toBe(1);
      expect(seen[0]).toBeGreaterThanOrEqual(MAINTENANCE_POLL_MS);
      expect(seen[0]).toBeLessThan(MAINTENANCE_POLL_MS + MAINTENANCE_JITTER_MS);
    }
    spy.mockRestore();
  });

  it('a failed read while ON keeps the panel and keeps polling', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    m.read.mockResolvedValueOnce(ON('kept'));
    await checkMaintenance();
    m.read.mockResolvedValueOnce(FAILED);
    await vi.advanceTimersByTimeAsync(MAINTENANCE_POLL_MS);
    expect(maintenanceState()).toEqual({ on: true, reason: 'kept' });
    m.read.mockResolvedValueOnce(OFF);
    await vi.advanceTimersByTimeAsync(MAINTENANCE_POLL_MS);
    expect(m.read).toHaveBeenCalledTimes(3);
    expect(maintenanceState().on).toBe(false);
  });
});

describe('an older Hoody without the status route', () => {
  it('a 404 while ON lifts the panel, stops the poll and calls the lift handler; a timeout keeps it', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const lift = vi.fn();
    setMaintenanceLift(lift);
    m.read.mockResolvedValueOnce(ON('upgrade'));
    await checkMaintenance();
    // A timeout (the read's own 8 s deadline) keeps the state.
    m.read.mockImplementationOnce(() => new Promise(() => {}));
    await vi.advanceTimersByTimeAsync(MAINTENANCE_POLL_MS + 8000);
    expect(maintenanceState()).toEqual({ on: true, reason: 'upgrade' });
    expect(lift).not.toHaveBeenCalled();
    // A 404 is an answer: no gate there.
    m.read.mockResolvedValueOnce(MISSING);
    await vi.advanceTimersByTimeAsync(MAINTENANCE_POLL_MS);
    expect(maintenanceState()).toEqual({ on: false, reason: null });
    expect(lift).toHaveBeenCalledTimes(1);
    const n = m.read.mock.calls.length;
    await vi.advanceTimersByTimeAsync(10 * MAINTENANCE_POLL_MS);
    expect(m.read).toHaveBeenCalledTimes(n);
  });

  it('a 404 at the boot read shows nothing', async () => {
    m.read.mockResolvedValueOnce(MISSING);
    expect(await checkMaintenance()).toEqual({ on: false, reason: null });
  });
});

describe('ON then OFF', () => {
  it('notifies listeners once per change and calls the lift handler once', async () => {
    const seen: boolean[] = [];
    const off = onMaintenance(() => seen.push(maintenanceState().on));
    const lift = vi.fn();
    setMaintenanceLift(lift);
    m.read.mockResolvedValueOnce(ON()).mockResolvedValueOnce(ON()).mockResolvedValueOnce(OFF).mockResolvedValueOnce(OFF);
    await checkMaintenance();
    await checkMaintenance();
    expect(seen).toEqual([true]);
    expect(lift).not.toHaveBeenCalled();
    await checkMaintenance();
    await checkMaintenance();
    expect(seen).toEqual([true, false]);
    expect(lift).toHaveBeenCalledTimes(1);
    off();
  });

  it('a changed reason notifies, with no lift', async () => {
    const lift = vi.fn();
    setMaintenanceLift(lift);
    const l = vi.fn();
    onMaintenance(l);
    m.read.mockResolvedValueOnce(ON('a')).mockResolvedValueOnce(ON('b'));
    await checkMaintenance();
    await checkMaintenance();
    expect(l).toHaveBeenCalledTimes(2);
    expect(maintenanceState().reason).toBe('b');
    expect(lift).not.toHaveBeenCalled();
  });
});

describe('maintenanceTrigger: what an answer starts', () => {
  it('a 503 API_MAINTENANCE whose status read says OFF shows nothing', async () => {
    m.read.mockResolvedValue(OFF);
    maintenanceTrigger('maintenance');
    await flush();
    expect(m.read).toHaveBeenCalledTimes(1);
    expect(maintenanceState().on).toBe(false);
  });

  it('a 503 API_MAINTENANCE reads now each time while OFF; nothing while ON (the poll reads)', async () => {
    m.read.mockResolvedValue(OFF);
    maintenanceTrigger('maintenance');
    await flush();
    maintenanceTrigger('maintenance');
    await flush();
    expect(m.read).toHaveBeenCalledTimes(2);
    m.read.mockResolvedValue(ON());
    maintenanceTrigger('maintenance');
    await flush();
    expect(maintenanceState().on).toBe(true);
    maintenanceTrigger('maintenance');
    maintenanceTrigger('unavailable');
    await flush();
    expect(m.read).toHaveBeenCalledTimes(3);
  });

  it('any other 503 reads at most once per 30 s', async () => {
    m.read.mockResolvedValue(OFF);
    maintenanceTrigger('unavailable');
    await flush();
    maintenanceTrigger('unavailable');
    await flush();
    expect(m.read).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    maintenanceTrigger('unavailable');
    await flush();
    expect(m.read).toHaveBeenCalledTimes(2);
  });

  it('a read still out when the state was reset changes nothing', async () => {
    let done!: (r: ApiStatusRead) => void;
    m.read.mockReturnValueOnce(new Promise((r) => { done = r; }));
    void checkMaintenance();
    resetMaintenanceForTests();
    done(ON());
    await flush();
    expect(maintenanceState().on).toBe(false);
  });
});
