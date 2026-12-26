// Vitest: the schedules list reads nothing for a computer that is not running, and its 30 s poll skips a hidden tab.
import { act, renderHook } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Load = { resolve: (v: object) => void };
const ctl = vi.hoisted(() => ({ loads: [] as Load[], visible: true }));

vi.mock('@core', async (orig) => {
  const real = await orig<Record<string, unknown> & { hostEnv: () => Record<string, unknown> }>();
  return {
    ...real,
    fixtureModeActive: () => false,
    useCore: () => ({ gen: 1, account: 'u1', realm: 'all' }),
    useCurrentComputer: () => ({ container: { id: 'A' } }),
    capture: () => ({ computer: 'A' }),
    api: async (_route: unknown, input: { signal: AbortSignal }) => input,
    version: async () => ({}),
    hostEnv: () => ({ ...real.hostEnv(), visible: () => ctl.visible }),
  };
});
vi.mock('./live', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  loadSchedules: async () => new Promise((resolve) => ctl.loads.push({ resolve })),
}));

const { useSchedules } = await import('./data');
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

beforeEach(() => { vi.useFakeTimers(); ctl.loads = []; ctl.visible = true; });
afterEach(() => { vi.useRealTimers(); });

describe('schedules list: what it reads', () => {
  it('a computer that is not running is neither read nor polled; it is read once it runs', async () => {
    const { rerender } = renderHook((on: boolean) => useSchedules(on), { initialProps: false });
    await flush();
    await act(async () => { vi.advanceTimersByTime(90000); });
    await flush();
    expect(ctl.loads).toHaveLength(0);
    rerender(true);
    await flush();
    expect(ctl.loads).toHaveLength(1);
  });

  it('a computer that stops, runs and stops again before the new read answers: its list stays all the way', async () => {
    const { rerender, result } = renderHook((on: boolean) => useSchedules(on), { initialProps: true });
    await flush();
    await act(async () => { ctl.loads[0]!.resolve({}); await Promise.resolve(); });
    await flush();
    expect(result.current.data).toBeDefined();
    for (const on of [false, true, false]) {
      rerender(on);
      await flush();
      expect(result.current.data, String(on)).toBeDefined();
    }
    expect(ctl.loads).toHaveLength(2);
  });

  it('a hidden tab skips the poll; the next poll once it shows again reads', async () => {
    renderHook(() => useSchedules());
    await flush();
    expect(ctl.loads).toHaveLength(1);
    await act(async () => { ctl.loads[0]!.resolve({}); await Promise.resolve(); });
    await flush();
    ctl.visible = false;
    await act(async () => { vi.advanceTimersByTime(90000); });
    await flush();
    expect(ctl.loads).toHaveLength(1);
    ctl.visible = true;
    await act(async () => { vi.advanceTimersByTime(30000); });
    await flush();
    expect(ctl.loads).toHaveLength(2);
  });
});
