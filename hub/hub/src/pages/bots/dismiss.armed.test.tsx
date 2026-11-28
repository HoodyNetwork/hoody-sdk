// Vitest on a live page: a change's warned Dismiss frees, each by its own token, the holds its banner showed when the
// warning opened, never one held after them under the same change, and an identity-less hold never through core's
// free-all. Core's lock is stood in for, so the held set can change while the change
// stays pending throughout (another tab's send replacing the shown one: this page never sees it run).
import { CoreQueryProvider, queryClient } from '@core';
import type * as Core from '@core';
import { boot, onFetch, settle } from '@core/test/env';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTargets, useSaveSettings } from './data';

type Row = { identity: unknown; hold: string };
const lock = vi.hoisted(() => ({
  rows: [] as Row[],
  dismiss: vi.fn(),
  dismissOne: vi.fn(async (_identity: unknown, _only?: { hold?: string }) => true),
}));

vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  const useLockedChange: typeof core.useLockedChange = (...a) => {
    const real = core.useLockedChange(...a);
    return { ...real, state: 'pending', heldBy: 'self', held: () => lock.rows, dismiss: lock.dismiss, dismissOne: lock.dismissOne } as typeof real;
  };
  return { ...core, useLockedChange };
});

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const ctx = { botKey: `c1~${R1}~chief`, uid: 'u-chief' };
const A: Row = { identity: { fields: 'name' }, hold: 'hold-a' };
const B: Row = { identity: { fields: 'role' }, hold: 'hold-b' };
const flush = async () => {
  for (let i = 0; i < 10; i++) await settle();
};

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
  onFetch(() => ({ status: 200, body: { data: {} } }));
  lock.rows = [];
  lock.dismiss.mockClear();
  lock.dismissOne.mockClear();
});

describe('the warned Dismiss', () => {
  it('frees the hold the banner showed when its warning opened, and a save held after it stays held', async () => {
    lock.rows = [A];
    const h = renderHook(() => useSaveSettings(ctx), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(h.result.current.outcome).toBe('pending');
    // The warning opens: the kit keeps the Dismiss the banner had then.
    const opened = h.result.current.dismiss;
    // The shown hold settles and another is held in its place; the warning stays open (pending throughout).
    lock.rows = [B];
    h.rerender();
    await act(async () => {
      opened();
      await flush();
    });
    expect(lock.dismiss).not.toHaveBeenCalled();
    expect(lock.dismissOne.mock.calls.map((c) => c[1]?.hold)).toEqual(['hold-a']);
    // The banner shown now stands for the later hold: its Dismiss frees that one.
    lock.dismissOne.mockClear();
    await act(async () => {
      h.result.current.dismiss();
      await flush();
    });
    expect(lock.dismissOne.mock.calls.map((c) => c[1]?.hold)).toEqual(['hold-b']);
  });

  it("a hold that records no identity (a previous build's) is freed by its own token, never through core's free-all", async () => {
    lock.rows = [{ identity: undefined, hold: 'old' }];
    const h = renderHook(() => useSaveSettings(ctx), { wrapper: CoreQueryProvider });
    await act(flush);
    const opened = h.result.current.dismiss;
    // Replaced while the warning is open: the newer send is not touched.
    lock.rows = [{ identity: undefined, hold: 'newer' }];
    h.rerender();
    await act(async () => {
      opened();
      await flush();
    });
    expect(lock.dismiss).not.toHaveBeenCalled();
    expect(lock.dismissOne.mock.calls).toEqual([[undefined, { hold: 'old' }]]);
  });

  it('a banner that showed no hold frees nothing', async () => {
    const h = renderHook(() => useSaveSettings(ctx), { wrapper: CoreQueryProvider });
    await act(flush);
    await act(async () => {
      h.result.current.dismiss();
      await flush();
    });
    expect(lock.dismiss).not.toHaveBeenCalled();
    expect(lock.dismissOne).not.toHaveBeenCalled();
  });
});
