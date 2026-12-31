// Vitest: the Support menu count (count.ts over data.ts useCountPages) stays right between reads.
// - A re-read that fails for a passing reason (a busy API, a lost answer) keeps the last complete count of the same
//   account; a refusal (403) takes it away.
// - In a terminal, which tells the Hub of no window focus or visibility, the count's pages are read again every minute
//   while the count is read; on the web, focus does that and no timer runs.
import { act, renderPage, waitFor } from '@app/testing';
import { CoreQueryProvider, queryClient } from '@core';
import { webHostEnv } from '@core/host-env';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUnreadCount } from './count';
import { REREAD_MS } from './data';
import type * as Fixtures from './fixtures';
import page from './page';

// How the count's own reads (limit 50) are answered now, and how many were asked.
const w = vi.hoisted(() => ({ mode: 'ok' as 'ok' | 'busy' | 'lost' | 'refused', reads: 0 }));
vi.mock('./fixtures', async (importOriginal) => {
  const orig = (await importOriginal()) as typeof Fixtures & { default: { default: string; states: Record<string, unknown[]> } };
  const { answers, reply } = await import('@core');
  const { routes } = await import('./routes');
  const count = reply(routes.list, () => {
    w.reads++;
    if (w.mode === 'busy') return answers.refused(503, 'SERVICE_UNAVAILABLE');
    if (w.mode === 'lost') return answers.lost(0);
    if (w.mode === 'refused') return answers.refused(403, 'FORBIDDEN');
    return answers.ok({ data: { tickets: [orig.T_WAITING, orig.T_OPEN, orig.T_CLOSED_UNREAD, orig.T_CLOSED], next_cursor: null } });
  }, { when: (r) => r.query.limit === '50' });
  return { ...orig, default: { ...orig.default, states: { ...orig.default.states, countFlaky: [count, ...orig.default.states.default!] } } };
});

const SLOW = { timeout: 15000 };
/** Polls via real setTimeout while setInterval is faked (testing-library waitFor polls with setInterval). */
async function waitReal(fn: () => void): Promise<void> {
  for (let i = 0; i < 200; i++) {
    try {
      fn();
      return;
    } catch (err) {
      if (i === 199) throw err;
      await act(async () => { await new Promise((r) => setTimeout(r, 25)); });
    }
  }
}
/** The count's list reads in the cache (limit 50) and whether the last answer of each failed. */
const countQueries = () => queryClient.getQueryCache().findAll().filter((q) => (q.queryKey as unknown[]).some((k) => (k as { limit?: number } | null)?.limit === 50));
const focus = () => act(() => { window.dispatchEvent(new Event('focus')); });

beforeEach(() => {
  w.mode = 'ok';
  w.reads = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the Support menu count between reads', () => {
  it.each([
    ['a busy API (503)', 'busy'],
    ['a lost answer', 'lost'],
  ] as const)('a re-read that fails for %s keeps the last complete count', async (_, mode) => {
    await renderPage(page, { state: 'countFlaky', path: '/support' });
    const { result } = renderHook(() => useUnreadCount(), { wrapper: CoreQueryProvider });
    await waitFor(() => expect(result.current).toBe(2), SLOW);
    w.mode = mode;
    const before = w.reads;
    focus();
    await waitFor(() => expect(w.reads).toBeGreaterThan(before), SLOW);
    await waitFor(() => expect(countQueries().every((q) => q.state.status === 'error')).toBe(true), SLOW);
    expect(result.current).toBe(2);
  });

  it('a refusal takes the count away', async () => {
    await renderPage(page, { state: 'countFlaky', path: '/support' });
    const { result } = renderHook(() => useUnreadCount(), { wrapper: CoreQueryProvider });
    await waitFor(() => expect(result.current).toBe(2), SLOW);
    w.mode = 'refused';
    focus();
    await waitFor(() => expect(result.current).toBeNull(), SLOW);
  });

  it('in a terminal the count is read again every minute while it is read', async () => {
    await renderPage(page, { state: 'countFlaky', path: '/support' });
    vi.spyOn(webHostEnv, 'browserPage', 'get').mockReturnValue(false);
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { result } = renderHook(() => useUnreadCount(), { wrapper: CoreQueryProvider });
    await waitReal(() => expect(result.current).toBe(2));
    // The count can show from the page's own read while the hook's is still out; a timer that fires then joins that read.
    await waitReal(() => expect(countQueries().every((q) => q.state.fetchStatus === 'idle')).toBe(true));
    const before = w.reads;
    await act(async () => { vi.advanceTimersByTime(REREAD_MS); });
    await waitReal(() => expect(w.reads).toBeGreaterThan(before));
    // No longer read once nothing reads the count (the hook and the page, whose view reads it too, both gone).
    cleanup();
    const after = w.reads;
    await act(async () => { vi.advanceTimersByTime(REREAD_MS * 2); });
    expect(w.reads).toBe(after);
  }, 30_000);

  it('on the web no timer reads it again (focus does)', async () => {
    await renderPage(page, { state: 'countFlaky', path: '/support' });
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { result } = renderHook(() => useUnreadCount(), { wrapper: CoreQueryProvider });
    await waitReal(() => expect(result.current).toBe(2));
    const before = w.reads;
    await act(async () => { vi.advanceTimersByTime(REREAD_MS * 2); });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(w.reads).toBe(before);
  }, 30_000);
});
