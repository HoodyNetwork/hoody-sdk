// Vitest: the 30 s poll never cancels a read still in flight. A load that takes longer than the poll interval still shows,
// because the poll waits for it; the person's Refresh still starts a fresh read.
import { act, renderHook } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Load = { signal: AbortSignal; resolve: (v: object) => void };
const ctl = vi.hoisted(() => ({ loads: [] as Load[] }));

vi.mock('@core', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  fixtureModeActive: () => false,
  useCore: () => ({ gen: 1, account: 'u1', realm: 'all' }),
  useCurrentComputer: () => ({ container: { id: 'A' } }),
  capture: () => ({ computer: 'A' }),
  api: async (_route: unknown, input: { signal: AbortSignal }) => input,
  version: async () => ({}),
}));
vi.mock('./live', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  loadSchedules: async (call: (name: string) => Promise<{ signal: AbortSignal }>) => {
    const inp = await call('overview');
    return new Promise((resolve) => ctl.loads.push({ signal: inp.signal, resolve }));
  },
}));

const { useSchedules } = await import('./data');

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  ctl.loads = [];
});

describe('schedules list: polling', () => {
  it('a poll does not abort a slow read; that read shows when it ends', async () => {
    const { result } = renderHook(() => useSchedules());
    await flush();
    expect(ctl.loads).toHaveLength(1);
    const first = ctl.loads[0]!;
    await act(async () => {
      vi.advanceTimersByTime(30000);
    });
    await flush();
    expect(first.signal.aborted).toBe(false);
    expect(ctl.loads).toHaveLength(1);
    await act(async () => {
      first.resolve({ tag: 'slow' });
      await Promise.resolve();
    });
    await flush();
    expect((result.current.data as { tag?: string } | undefined)?.tag).toBe('slow');
    // With nothing in flight, the next poll reads again.
    await act(async () => {
      vi.advanceTimersByTime(30000);
    });
    await flush();
    expect(ctl.loads).toHaveLength(2);
  });

  it('the person\'s Refresh still replaces a read in flight', async () => {
    const { result } = renderHook(() => useSchedules());
    await flush();
    const first = ctl.loads[0]!;
    await act(async () => {
      void result.current.refetch();
      await Promise.resolve();
    });
    await flush();
    expect(first.signal.aborted).toBe(true);
    expect(ctl.loads).toHaveLength(2);
  });
});
