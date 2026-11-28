// Another tab's removal of a program (parts/remove.ts, lock REMOVE_LOCK) still out, or held once its answer is not
// known: this tab's removal store knows nothing of it, so core's lists are read (removalOut). While it is out or held,
// this tab sends no start, stop, restart or boot press of that program (pressBlocked, view.tsx run), and the removal
// hook's busy holds Remove and the row actions. The two-tab setting is busy.editout.test.ts's.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { CHANGE_STORE_KEY } from '@core/change-store';
import * as C from '@core/changes';
import { boot, R1, TARGET } from '@core/test/env';
import type { Row } from '../logic';
import { useRemoveProgram } from '../parts/RemoveProgram';
import { REMOVE_LOCK, removeBusy, removeStore } from '../parts/remove';
import { pressBlocked, removalOut } from './busy';

const metaOf = (identity: Record<string, unknown>) => ({ base: 'lock:' + REMOVE_LOCK, target: { project: { id: 'p1' }, container: { id: 'c1' } }, realm: R1, identity, by: 'q:test@' + REMOVE_LOCK });
const outs: Array<() => void> = [];
async function removalOutInA(identity: Record<string, unknown>) {
  let open: (v: { outcome: 'pending'; idem: string }) => void = () => {};
  const p = new Promise<{ outcome: 'pending'; idem: string }>((r) => { open = r; });
  outs.push(() => open({ outcome: 'pending', idem: 'K-after' }));
  const send = vi.fn((_k: string | undefined) => p);
  const done = C.guarded(C.realmScoped(`${REMOVE_LOCK}|${String(identity.id)}`), 'd', send, metaOf(identity) as never);
  for (let i = 0; i < 20 && !send.mock.calls.length; i++) await Promise.resolve();
  expect(send).toHaveBeenCalledTimes(1);
  C.reloadChangesForTests();
  return { open, done };
}
const announce = () => window.dispatchEvent(new StorageEvent('storage', { key: CHANGE_STORE_KEY }));
const row = (id: string): Row => ({ key: `prog:${id}`, id, scope: 'yours', name: `p${id}`, state: 'stopped', partsUp: 0 }) as unknown as Row;
const PART = 'acct|r1|p1/c1';

beforeEach(() => { boot({ realm: R1 }); removeStore.reset(); });
afterEach(async () => { for (const o of outs.splice(0)) o(); for (let i = 0; i < 50; i++) await Promise.resolve(); });

describe('another tab\'s removal of a program', () => {
  it('while its request is out: no press of that program is sent here, and Remove and its actions wait', async () => {
    await removalOutInA({ id: '7', name: 'p7' });
    expect(removeBusy(removeStore.get(`${PART}|prog:7`))).toBe(false);
    expect(removalOut(TARGET, '7')).toBe(true);
    expect(pressBlocked(PART, TARGET, row('7'))).toBe(true);
    expect(pressBlocked(PART, TARGET, row('8'))).toBe(false);
    const h = renderHook(() => useRemoveProgram({ part: PART, target: TARGET, rows: [row('7'), row('8')], refetch: () => undefined, blocked: () => false }));
    expect(h.result.current.busy('prog:7')).toBe(true);
    expect(h.result.current.busy('prog:8')).toBe(false);
    h.result.current.ask(row('7'));
    h.rerender();
    expect(h.result.current.asked).toBeNull();
  });

  it('once its answer is not known (held): still blocks the presses, as the hold', async () => {
    const a = await removalOutInA({ id: '7', name: 'p7' });
    a.open({ outcome: 'pending', idem: 'KA' });
    await a.done;
    announce();
    expect(C.sendingChanges(REMOVE_LOCK)).toEqual([]);
    expect(pressBlocked(PART, TARGET, row('7'))).toBe(true);
  });

  it('a temporary row is never named by a removal', async () => {
    await removalOutInA({ id: '7', name: 'p7' });
    expect(pressBlocked(PART, TARGET, { key: 'temp:7', id: '7' })).toBe(false);
  });

  it('nothing out, nothing held: nothing waits', () => {
    expect(pressBlocked(PART, TARGET, row('7'))).toBe(false);
  });
});
