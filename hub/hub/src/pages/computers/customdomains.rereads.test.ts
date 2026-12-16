// Use your own domain, HTTPS list: while it shows, it is read again every 30 s for 5 min after a check's answer, once
// when the check pace (5 min) has passed, and every 60 s for at most 30 min of open time while a domain is not ready.
// Nothing runs once the list unmounts.
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHECK_PACE_MS, REREAD_EVERY_MS, REREAD_FOR_MS, WATCH_EVERY_MS, WATCH_FOR_MS, needsWatch, nextDeadline, useHttpsRereads } from './parts/customDomains';

const T0 = Date.parse('2026-12-05T10:00:00Z');

describe('HTTPS list rereads', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0); });
  afterEach(() => { vi.useRealTimers(); });

  it('after a check: every 30 s for 5 minutes, plus one read once the check pace has passed, then stops', () => {
    const reread = vi.fn();
    renderHook(() => useHttpsRereads(T0, false, null, reread));
    vi.advanceTimersByTime(REREAD_EVERY_MS - 1);
    expect(reread).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(reread).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(REREAD_FOR_MS - REREAD_EVERY_MS);
    expect(reread).toHaveBeenCalledTimes(REREAD_FOR_MS / REREAD_EVERY_MS);
    // The check pace read, a second after the 5 minutes.
    vi.advanceTimersByTime(CHECK_PACE_MS + 1000 - REREAD_FOR_MS);
    expect(reread).toHaveBeenCalledTimes(REREAD_FOR_MS / REREAD_EVERY_MS + 1);
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(reread).toHaveBeenCalledTimes(REREAD_FOR_MS / REREAD_EVERY_MS + 1);
  });

  it('while a domain is not ready: every 60 s, with no 5-minute cut, until 30 minutes after the list opened', () => {
    const reread = vi.fn();
    renderHook(() => useHttpsRereads(null, true, null, reread));
    vi.advanceTimersByTime(WATCH_EVERY_MS);
    expect(reread).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10 * 60 * 1000);
    expect(reread).toHaveBeenCalledTimes(11);
    vi.advanceTimersByTime(WATCH_FOR_MS);
    const n = reread.mock.calls.length;
    expect(n).toBeLessThanOrEqual(WATCH_FOR_MS / WATCH_EVERY_MS);
    expect(n).toBeGreaterThanOrEqual(WATCH_FOR_MS / WATCH_EVERY_MS - 1);
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(reread).toHaveBeenCalledTimes(n);
  });

  it('the 30-minute cap counts from when the list opened, not from when watching started', () => {
    const reread = vi.fn();
    const h = renderHook(({ watch }) => useHttpsRereads(null, watch, null, reread), { initialProps: { watch: false } });
    vi.advanceTimersByTime(WATCH_FOR_MS);
    h.rerender({ watch: true });
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(reread).not.toHaveBeenCalled();
  });

  it('all ready (or no check): never reads again by itself', () => {
    const reread = vi.fn();
    renderHook(() => useHttpsRereads(null, false, null, reread));
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(reread).not.toHaveBeenCalled();
    expect(needsWatch([{ state: 'ok' }, { state: 'ok' }])).toBe(false);
    for (const state of ['pending', 'backoff', 'failed', 'unknown']) expect(needsWatch([{ state: 'ok' }, { state }]), state).toBe(true);
  });

  it('a closed list (unmounted) stops every timer', () => {
    const reread = vi.fn();
    const h = renderHook(() => useHttpsRereads(T0, true, T0 + 60 * 1000, reread));
    h.unmount();
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(reread).not.toHaveBeenCalled();
  });

  it('a 45-minute retry_at gives one read at 45 minutes, past the 30-minute watch, so Check again comes back', () => {
    const reread = vi.fn();
    const retryAt = new Date(T0 + 45 * 60 * 1000).toISOString();
    const deadline = nextDeadline([{ canCheckAgain: false, retryAt }, { canCheckAgain: true, retryAt: new Date(T0 + 60 * 1000).toISOString() }, { canCheckAgain: false, retryAt: null }], T0);
    expect(deadline).toBe(T0 + 45 * 60 * 1000);
    renderHook(() => useHttpsRereads(null, false, deadline, reread));
    vi.advanceTimersByTime(45 * 60 * 1000);
    expect(reread).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(reread).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    expect(reread).toHaveBeenCalledTimes(1);
  });

  it('a deadline more than 24 hours away gets no timer', () => {
    const reread = vi.fn();
    renderHook(() => useHttpsRereads(null, false, T0 + 25 * 60 * 60 * 1000, reread));
    vi.advanceTimersByTime(26 * 60 * 60 * 1000);
    expect(reread).not.toHaveBeenCalled();
  });

  it('a check at minute 40 restarts the 30-minute watch, even after its note ages out', () => {
    const reread = vi.fn();
    const h = renderHook(({ last }) => useHttpsRereads(last, true, null, reread), { initialProps: { last: null as number | null } });
    vi.advanceTimersByTime(40 * 60 * 1000);
    const before = reread.mock.calls.length;
    expect(before).toBeLessThanOrEqual(30);
    // No watch read between minute 30 and 40.
    reread.mockClear();
    const at = Date.now();
    h.rerender({ last: at });
    // The note ages out after 5 minutes: last goes back to null, the window stays restarted.
    vi.advanceTimersByTime(6 * 60 * 1000);
    h.rerender({ last: null });
    reread.mockClear();
    vi.advanceTimersByTime(10 * 60 * 1000);
    // Minutes 46-56: the watch reads every 60 s (about 10).
    expect(reread.mock.calls.length).toBeGreaterThanOrEqual(9);
    vi.advanceTimersByTime(20 * 60 * 1000);
    reread.mockClear();
    vi.advanceTimersByTime(60 * 60 * 1000);
    // Past minute 70 (40 + 30): stopped.
    expect(reread).not.toHaveBeenCalled();
  });
});
