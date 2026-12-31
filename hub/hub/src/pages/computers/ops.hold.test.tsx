// Lifecycle presses and Check again on the Computers page: Check again reads and judges only the hold the row
// shows (never another computer's held change), and two presses before React commits the first send once and the
// row stays busy while that request is out.
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PressEnd } from './parts/ops';
import type { Computer } from './types';

const st = vi.hoisted(() => ({
  holds: [] as { identity: unknown; hold?: string; key: string; from: null }[],
  run: [] as unknown[],
  leave: [] as ({ withdrawn?: boolean; still?: () => Promise<boolean> } | undefined)[],
  readBack: [] as unknown[],
  release: null as null | ((v: unknown) => void),
}));
const lifecycle = {
  run: (v: unknown, leave?: { withdrawn?: boolean; still?: () => Promise<boolean> }) => { st.run.push(v); st.leave.push(leave); return new Promise((r) => { st.release = r; }); },
  readBack: (only?: unknown) => { st.readBack.push(only); return Promise.resolve(true); },
};
vi.mock('./data', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useLifecycle: () => lifecycle }));
vi.mock('@core', async (orig) => {
  const real = await orig<Record<string, unknown> & { computerLifecycle: object }>();
  return {
    ...real,
    heldChanges: (lock: string) => (lock === 'computer.lifecycle' ? st.holds : []),
    computerLifecycle: { ...real.computerLifecycle, forPage: () => ({ heldBy: () => 'self', dismiss: async () => true }) },
  };
});

const { useLifecycleOps } = await import('./parts/ops');
const A = { id: 'a'.repeat(24), name: 'atlas', status: 'stopped' } as unknown as Computer;
const B = { id: 'b'.repeat(24), name: 'cedar', status: 'stopped' } as unknown as Computer;

beforeEach(() => { st.holds = []; st.run = []; st.leave = []; st.readBack = []; st.release = null; });

describe('computers lifecycle ops', () => {
  it("Check again on one held row reads that row's hold only", async () => {
    st.holds = [
      { identity: { computer: A.id, op: 'stop' }, hold: 'hold-a', key: 'k1', from: null },
      { identity: { computer: B.id, op: 'stop' }, hold: 'hold-b', key: 'k2', from: null },
    ];
    const hook = renderHook(() => useLifecycleOps(async () => undefined));
    expect(hook.result.current.ops[A.id]?.hold).toBe('hold-a');
    await act(async () => { await hook.result.current.check(A); });
    expect(st.readBack).toEqual([{ hold: 'hold-a' }]);
  });

  it('Check again on a held row without a token reads the list for display and judges no hold', async () => {
    st.holds = [
      { identity: { computer: A.id, op: 'stop' }, key: 'k1', from: null },
      { identity: { computer: B.id, op: 'stop' }, hold: 'hold-b', key: 'k2', from: null },
    ];
    let reloads = 0;
    const hook = renderHook(() => useLifecycleOps(async () => { reloads++; }));
    expect(hook.result.current.ops[A.id]?.kind).toBe('pending');
    expect(hook.result.current.ops[A.id]?.hold).toBeUndefined();
    await act(async () => { await hook.result.current.check(A); });
    expect(st.readBack).toEqual([]);
    expect(reloads).toBe(1);
    expect(hook.result.current.ops[A.id]?.kind).toBe('pending');
    expect(hook.result.current.ops[B.id]?.kind).toBe('pending');
  });

  it('two presses before a render send once and the row stays busy while the first is out', async () => {
    const hook = renderHook(() => useLifecycleOps(async () => undefined));
    const run = hook.result.current.run;
    let first!: Promise<PressEnd>, second!: Promise<PressEnd>;
    act(() => { first = run(A, 'start'); second = run(A, 'start'); });
    await act(async () => { await second; });
    expect(st.run).toHaveLength(1);
    expect(hook.result.current.ops[A.id]?.kind).toBe('busy');
    await act(async () => { st.release?.({ outcome: 'done' }); await first; });
    expect(hook.result.current.ops[A.id]).toBeUndefined();
    // The guard ends with the send: a later press goes out.
    act(() => { void hook.result.current.run(A, 'start'); });
    expect(st.run).toHaveLength(2);
  });

  it('a restart that has not left yet is taken back when the page closes; a stop is not', () => {
    const hook = renderHook(() => useLifecycleOps(async () => undefined));
    act(() => { void hook.result.current.run(A, 'restart'); void hook.result.current.run(B, 'stop'); });
    expect(st.leave[0]).toBeDefined();
    expect(st.leave[0]?.withdrawn).toBeFalsy();
    expect(st.leave[1]).toBeUndefined();
    hook.unmount();
    expect(st.leave[0]?.withdrawn).toBe(true);
  });

  it('a computer that hangs can be restarted here: the press goes to core at once, and nothing asks first whether it answers', async () => {
    const asked = vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise<Response>(() => undefined));
    try {
      const hook = renderHook(() => useLifecycleOps(async () => undefined));
      act(() => { void hook.result.current.run({ ...A, status: 'running' } as Computer, 'restart'); });
      expect(st.run).toEqual([{ id: A.id, op: 'restart' }]);
      expect(await st.leave[0]?.still?.()).toBe(true);
      expect(asked).not.toHaveBeenCalled();
    } finally { asked.mockRestore(); }
  });

  it('a stop that went through stays "Stopping" until the list was read again, so the old state never comes back between', async () => {
    let answer!: () => void;
    const hook = renderHook(() => useLifecycleOps(() => new Promise<void>((r) => { answer = r; })));
    let pressed!: Promise<PressEnd>;
    act(() => { pressed = hook.result.current.run(B, 'stop'); });
    await act(async () => { st.release?.({ outcome: 'done' }); await Promise.resolve(); });
    expect(hook.result.current.ops[B.id]).toEqual({ kind: 'busy', op: 'stop' });
    await act(async () => { answer(); await pressed; });
    expect(hook.result.current.ops[B.id]).toBeUndefined();
  });

  it('a list that can\'t be read after it ends the busy mark too', async () => {
    const hook = renderHook(() => useLifecycleOps(() => Promise.reject(new Error('offline'))));
    let pressed!: Promise<PressEnd>;
    act(() => { pressed = hook.result.current.run(B, 'stop'); });
    await act(async () => { st.release?.({ outcome: 'done' }); await pressed; });
    expect(hook.result.current.ops[B.id]).toBeUndefined();
  });
});
