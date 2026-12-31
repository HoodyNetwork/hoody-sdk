// The notice of a disk that runs low: once per level and server, not in a hidden tab, not when the open page showed it.
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore, keepRoom, resetRoomCheck, roomSaid } from '@core';
import type * as Nav from '@kit/nav';
import type * as Toasts from '@kit/states/Toast.store';

const toast = vi.hoisted(() => vi.fn((_content: Toasts.ToastContentData, _ms?: number) => 'k1'));
const shut = vi.hoisted(() => vi.fn());
const go = vi.hoisted(() => vi.fn());
vi.mock('@kit/nav', async (orig) => ({ ...(await orig<typeof Nav>()), useGo: () => go }));
vi.mock('@kit/states/Toast.store', async (orig) => ({ ...(await orig<typeof Toasts>()), showToast: toast, closeToast: shut }));
const { RoomWatch } = await import('./RoomWatch');

const GB = 1024 ** 3, S = 'c'.repeat(24);
const rows = [{ id: '1'.repeat(24), name: 'atlas', project_id: 'a'.repeat(24), server_id: S, server_display_name: 'Bright Lynx', status: 'running' }];
const use = (gb: number) => act(() => { keepRoom([{ id: rows[0]!.id, disk: { root: { usage: gb * GB, total: 75 * GB } } }]); });
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const see = (v: 'visible' | 'hidden') => { vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(v); vi.spyOn(document, 'hidden', 'get').mockReturnValue(v === 'hidden'); act(() => { document.dispatchEvent(new Event('visibilitychange')); }); };

beforeEach(() => { vi.useFakeTimers(); toast.mockClear(); shut.mockClear(); go.mockClear(); resetRoomCheck(); bootFixtureCore({ rules: [] }); see('visible'); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('the notice', () => {
  it('comes once for low and once for full, and leads to a computer on the server', async () => {
    render(<RoomWatch rows={rows} account="u1" />);
    use(40);
    await pass(3000);
    expect(toast).not.toHaveBeenCalled();
    use(70);
    await pass(3000);
    use(70.5);
    await pass(3000);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast.mock.calls[0]![0]).toMatchObject({ title: 'Disk almost full on Bright Lynx', tone: 'warn' });
    toast.mock.calls[0]![0].action!.onAction();
    expect(go).toHaveBeenCalledWith(expect.stringContaining('/computers?sel=atlas'));
    use(74.8);
    await pass(3000);
    expect(toast).toHaveBeenCalledTimes(2);
    expect(toast.mock.calls[1]![0]).toMatchObject({ title: 'Disk full on Bright Lynx', tone: 'error' });
    // Low goes by itself, full stays until it is closed.
    expect(toast.mock.calls.map((c) => c[1] as number | undefined)).toEqual([12_000, undefined]);
  });

  it('that says full goes once there is room again', async () => {
    render(<RoomWatch rows={rows} account="u1" />);
    use(74.8);
    await pass(3000);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(shut).not.toHaveBeenCalled();
    use(30);
    await pass(3000);
    expect(shut).toHaveBeenCalledExactlyOnceWith('k1');
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it('is left out when the open page already shows it', async () => {
    render(<RoomWatch rows={rows} account="u1" />);
    use(70);
    act(() => { roomSaid(S, 'low'); });
    await pass(3000);
    expect(toast).not.toHaveBeenCalled();
  });

  it('waits while the tab is hidden', async () => {
    render(<RoomWatch rows={rows} account="u1" />);
    see('hidden');
    use(70);
    await pass(5000);
    expect(toast).not.toHaveBeenCalled();
    see('visible');
    await pass(3000);
    expect(toast).toHaveBeenCalledTimes(1);
  });
});
