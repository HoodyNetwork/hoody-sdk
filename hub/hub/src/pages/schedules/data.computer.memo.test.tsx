// Vitest: the computer the schedules page shows is the same object while its name and state stay the same. The page's
// sign-in box keys on it: a new object on every render re-ran the agent's sign-in reads on every poll and every change.
import { renderHook } from '@app/testing';
import { describe, expect, it, vi } from 'vitest';

const shell = vi.hoisted(() => ({ name: 'atlas', running: true as boolean }));
vi.mock('@core', async (orig) => ({ ...(await orig<Record<string, unknown>>()), fixtureModeActive: () => false, useCurrentComputer: () => ({ container: { id: 'A' } }) }));
// A fresh list (and fresh rows) on every render, as the shell's own data gives after any change.
vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useShellData: () => ({ computers: [{ id: 'A', name: shell.name, running: shell.running }] }) }));

const { useComputer } = await import('./data');

describe('schedules: the computer shown', () => {
  it('is the same object across renders while its name and state are the same, and a new one when either changes', () => {
    const { result, rerender } = renderHook(() => useComputer());
    const first = result.current.data;
    expect(first).toEqual({ name: 'atlas', status: 'running' });
    rerender();
    rerender();
    expect(result.current.data).toBe(first);
    shell.running = false;
    rerender();
    expect(result.current.data).toEqual({ name: 'atlas', status: 'stopped' });
    expect(result.current.data).not.toBe(first);
  });
});
