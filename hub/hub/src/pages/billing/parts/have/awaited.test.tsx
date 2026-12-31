// A server paid for comes by itself, also after its order window is closed: the list goes on looking until it runs.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LATER_MS, SOON_MS, awaitServer, serverIsThere, useAwaited } from './awaited';

const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe('a server paid for', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { serverIsThere('srv'); vi.useRealTimers(); });

  it('is looked for until it runs, and then no more', () => {
    const again = vi.fn();
    const { rerender } = renderHook(({ there }) => useAwaited(() => there, false, again), { initialProps: { there: false } });
    pass(SOON_MS * 3);
    expect(again).not.toHaveBeenCalled();
    act(() => awaitServer('srv'));
    pass(SOON_MS * 3);
    expect(again).toHaveBeenCalledTimes(3);
    rerender({ there: true });
    again.mockClear();
    pass(LATER_MS * 4);
    expect(again).not.toHaveBeenCalled();
  });

  it('less often after a minute, and no longer than an hour', () => {
    const again = vi.fn();
    renderHook(() => useAwaited(() => false, false, again));
    act(() => awaitServer('srv'));
    pass(65_000);
    again.mockClear();
    pass(LATER_MS * 4);
    expect(again.mock.calls.length).toBeLessThanOrEqual(4);
    pass(61 * 60_000);
    again.mockClear();
    pass(LATER_MS * 10);
    expect(again).not.toHaveBeenCalled();
  });

  it('one the list shows as being set up is looked for as well, without a purchase in this window', () => {
    const again = vi.fn();
    renderHook(() => useAwaited(() => false, true, again));
    pass(LATER_MS * 2);
    expect(again).toHaveBeenCalledTimes(2);
  });
});
