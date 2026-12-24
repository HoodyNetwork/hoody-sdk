// Vitest: back after the connection was lost, the Bot pane's line says nothing the old view said until a view read since
// answers (useReconciled): no frame says the connection is back before that, no timer ends it, and another Bot opened in
// the pane is caught up the same way. The connection itself (useConn): a dropped stream is said only after a while with no
// read answering, and a hidden page's closed stream is no drop. And the browser's own online state (useOnline), which Send
// waits on.
import { act, renderHook } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Conn } from './activityState';
import { RECONNECT_SAY_MS, replyCut, useConn, useOnline, useReconciled } from './parts/useBotActivity';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(10_000);
});
afterEach(() => vi.useRealTimers());

type P = { key: string; conn: Conn; viewAt: number };

describe('the connection back (useReconciled)', () => {
  it('reconnecting from the first frame back until a view read since answers, however long that takes; read once', () => {
    const readView = vi.fn();
    const h = renderHook((p: P) => useReconciled(p.key, p.conn, p.viewAt, readView), { initialProps: { key: 'a', conn: 'ok', viewAt: 9_000 } });
    expect(h.result.current).toEqual({ conn: 'ok', backAt: 0 });
    h.rerender({ key: 'a', conn: 'offline', viewAt: 9_000 });
    expect(h.result.current.conn).toBe('offline');
    vi.setSystemTime(20_000);
    h.rerender({ key: 'a', conn: 'ok', viewAt: 9_000 });
    // The very render that has the connection back already says it reconnects (set before paint).
    expect(h.result.current).toEqual({ conn: 'reconnecting', backAt: 20_000 });
    expect(readView).toHaveBeenCalledTimes(1);
    // A minute with no view answering: still reconnecting (time proves nothing).
    act(() => vi.advanceTimersByTime(60_000));
    vi.setSystemTime(80_000);
    h.rerender({ key: 'a', conn: 'ok', viewAt: 9_000 });
    expect(h.result.current.conn).toBe('reconnecting');
    // A view that answered since: what runs is known again.
    h.rerender({ key: 'a', conn: 'ok', viewAt: 80_000 });
    expect(h.result.current.conn).toBe('ok');
    expect(readView).toHaveBeenCalledTimes(1);
  });

  it('a failed read meanwhile says the Bot cannot be reached', () => {
    const readView = vi.fn();
    const h = renderHook((p: P) => useReconciled(p.key, p.conn, p.viewAt, readView), { initialProps: { key: 'a', conn: 'reconnecting', viewAt: 9_000 } });
    h.rerender({ key: 'a', conn: 'ok', viewAt: 9_000 });
    expect(h.result.current.conn).toBe('reconnecting');
    h.rerender({ key: 'a', conn: 'unreachable', viewAt: 9_000 });
    expect(h.result.current.conn).toBe('unreachable');
  });

  it('another Bot opened after the connection came back is caught up too while its view was read before that', () => {
    const readView = vi.fn();
    const h = renderHook((p: P) => useReconciled(p.key, p.conn, p.viewAt, readView), { initialProps: { key: 'a', conn: 'offline', viewAt: 9_000 } });
    h.rerender({ key: 'a', conn: 'ok', viewAt: 9_000 });
    h.rerender({ key: 'a', conn: 'ok', viewAt: 12_000 });
    expect(h.result.current.conn).toBe('ok');
    expect(readView).toHaveBeenCalledTimes(1);
    // Bot B's cached view is from before the connection came back (10 s): read again, and no decision on it meanwhile.
    h.rerender({ key: 'b', conn: 'ok', viewAt: 5_000 });
    expect(h.result.current.conn).toBe('reconnecting');
    expect(readView).toHaveBeenCalledTimes(2);
    h.rerender({ key: 'b', conn: 'ok', viewAt: 13_000 });
    expect(h.result.current.conn).toBe('ok');
    // A Bot whose view was read since needs nothing, nor one never read yet (its first read under way).
    h.rerender({ key: 'c', conn: 'ok', viewAt: 11_000 });
    expect(h.result.current.conn).toBe('ok');
    h.rerender({ key: 'n', conn: 'ok', viewAt: 0 });
    expect(h.result.current.conn).toBe('ok');
    expect(readView).toHaveBeenCalledTimes(2);
  });

  it('a failed view read, then one that answers: that answer is the word, no "Reconnecting…" and no read after it', () => {
    const readView = vi.fn();
    const h = renderHook((p: P) => useReconciled(p.key, p.conn, p.viewAt, readView), { initialProps: { key: 'a', conn: 'ok', viewAt: 9_000 } });
    h.rerender({ key: 'a', conn: 'unreachable', viewAt: 9_000 });
    vi.setSystemTime(20_010);
    h.rerender({ key: 'a', conn: 'ok', viewAt: 20_000 });
    expect(h.result.current.conn).toBe('ok');
    expect(readView).not.toHaveBeenCalled();
    // A reply cut off before it is still told apart from one that moves after it.
    expect(replyCut(8_000, h.result.current.backAt, 20_000, false)).toBe(true);
  });

  it('a reply the loss cut off is not being written once a view read since says no turn runs; one that moves again is', () => {
    // Text last moved at 8 s, connection back at 10 s.
    expect(replyCut(8_000, 10_000, 9_000, false)).toBe(false); // no view read since: not known yet (the page says it reconnects)
    expect(replyCut(8_000, 10_000, 11_000, false)).toBe(true);
    expect(replyCut(8_000, 10_000, 11_000, true)).toBe(false); // the turn still runs: its stream may go on
    expect(replyCut(12_000, 10_000, 11_000, false)).toBe(false); // moved after the connection came back: live
    expect(replyCut(8_000, 0, 11_000, false)).toBe(false); // never lost: the stream is the word
    expect(replyCut(null, 10_000, 11_000, false)).toBe(false);
  });
});

type C = { key: string; online: boolean; streamLive: boolean; viewFailed: boolean; logReadAt: number; logFailed: boolean };
const c0: C = { key: 'a', online: true, streamLive: false, viewFailed: false, logReadAt: 0, logFailed: false };

describe('the connection (useConn)', () => {
  const setVisible = (v: boolean) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (v ? 'visible' : 'hidden') });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => !v });
    document.dispatchEvent(new Event('visibilitychange'));
  };
  afterEach(() => {
    Reflect.deleteProperty(document, 'visibilityState');
    Reflect.deleteProperty(document, 'hidden');
  });
  const hook = () => renderHook((p: C) => useConn(p.key, p), { initialProps: c0 });

  it('a stream that drops is said only after RECONNECT_SAY_MS with no read answering; a read since ends it', () => {
    const h = hook();
    expect(h.result.current).toBe('ok');
    h.rerender({ ...c0, streamLive: true });
    h.rerender({ ...c0, streamLive: false });
    expect(h.result.current).toBe('ok');
    act(() => vi.advanceTimersByTime(RECONNECT_SAY_MS + 5));
    expect(h.result.current).toBe('reconnecting');
    h.rerender({ ...c0, streamLive: false, logReadAt: Date.now() + 1 });
    expect(h.result.current).toBe('ok');
  });

  it('a read that fails since the drop does not end it', () => {
    const h = hook();
    h.rerender({ ...c0, streamLive: true });
    h.rerender({ ...c0, streamLive: false });
    act(() => vi.advanceTimersByTime(RECONNECT_SAY_MS + 5));
    h.rerender({ ...c0, streamLive: false, logReadAt: Date.now() + 1, logFailed: true });
    expect(h.result.current).toBe('reconnecting');
  });

  it('a stream never open is no drop; offline and a failed view read come first', () => {
    const h = hook();
    act(() => vi.advanceTimersByTime(RECONNECT_SAY_MS * 4));
    expect(h.result.current).toBe('ok');
    h.rerender({ ...c0, viewFailed: true });
    expect(h.result.current).toBe('unreachable');
    h.rerender({ ...c0, viewFailed: true, online: false });
    expect(h.result.current).toBe('offline');
  });

  it('a hidden page closes its stream on purpose: nothing is said, in sight again nothing is either until it opens', () => {
    const h = hook();
    h.rerender({ ...c0, streamLive: true });
    act(() => setVisible(false));
    h.rerender({ ...c0, streamLive: false });
    act(() => vi.advanceTimersByTime(RECONNECT_SAY_MS * 4));
    expect(h.result.current).toBe('ok');
    act(() => setVisible(true));
    act(() => vi.advanceTimersByTime(RECONNECT_SAY_MS * 4));
    expect(h.result.current).toBe('ok');
    // Open again in sight, then a real drop: said as before.
    h.rerender({ ...c0, streamLive: true });
    h.rerender({ ...c0, streamLive: false });
    act(() => vi.advanceTimersByTime(RECONNECT_SAY_MS + 5));
    expect(h.result.current).toBe('reconnecting');
  });

  it('another Bot starts with nothing dropped', () => {
    const h = hook();
    h.rerender({ ...c0, streamLive: true });
    h.rerender({ ...c0, streamLive: false });
    act(() => vi.advanceTimersByTime(RECONNECT_SAY_MS + 5));
    expect(h.result.current).toBe('reconnecting');
    h.rerender({ ...c0, key: 'b' });
    expect(h.result.current).toBe('ok');
  });
});

describe('the browser online (useOnline)', () => {
  it('starts from what the browser says and follows its offline and online events', () => {
    const set = (on: boolean) => {
      Object.defineProperty(navigator, 'onLine', { value: on, configurable: true });
      window.dispatchEvent(new Event(on ? 'online' : 'offline'));
    };
    try {
      Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
      const h = renderHook(() => useOnline());
      expect(h.result.current).toBe(false);
      act(() => set(true));
      expect(h.result.current).toBe(true);
      act(() => set(false));
      expect(h.result.current).toBe(false);
    } finally {
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    }
  });
});
