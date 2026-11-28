// Vitest: a press or a confirm of the VM flow (changes.ts) is judged against what the screen shows now, never against
// the render that made the handler. Each case keeps a handler from an earlier render, moves the screen on (another VM
// under the name, a row whose own read stopped proving it, another computer), then calls the kept handler: nothing is
// sent.
import { act, renderHook, renderPage, waitFor } from '@app/testing';
import type { Target } from '@core';
import { setTarget, snapshot } from '@core/ctx';
import { fixtureWorld, heldChanges } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
// fixtures.ts first: it imports fixtures.power and calls its states(), so it must start the cycle.
import './fixtures';
import { deletedHere, shownByBoth, shownOf, stillShown, useVmFlow, vmChange, VM_LOCK, type VmFlowOptions, type VmRef, type VmShown } from './changes';
import type * as DataModule from './data';
import { FX, requestLog } from './fixtures';
import { changeLog, resetPowerFixtures } from './fixtures.power';
import page from './page';
import { VM_OPS } from './power-logic';
import { useVmChanges } from './update';

// The VM's own read, with one change: only a read that already answered (a request out from before the change) is on
// offer. fetch() hands that answer back (a new run, Running: it would prove the start); readFresh() answers null, as core
// does for a read it could only join or answer from the cache.
const before = vi.hoisted(() => ({ on: false, fetched: [] as unknown[] }));
vi.mock('./data', async (orig) => {
  const m = await orig<typeof DataModule>();
  const proving = async (name: string) => ({ ...(await m.vmQ.fetch(name)), state: 'Running' as const, run: 'a1b2c3d4000000ff' });
  return {
    ...m,
    vmQ: {
      ...m.vmQ,
      fetch: (k: DataModule.VmKey) => { before.fetched.push(k); return before.on ? proving(typeof k === 'string' ? k : k.name) : m.vmQ.fetch(k); },
      readFresh: (k: DataModule.VmKey) => (before.on ? Promise.resolve(null) : m.vmQ.readFresh(k)),
    },
  };
});

const settle = (ms = 400) => new Promise((r) => setTimeout(r, ms));
const win11 = FX.VMS.details.find((d) => d.name === 'win11') as { vm_id: string };
const REF: VmRef = { vmId: win11.vm_id, name: 'win11', run: null };
const OTHER_ID = '0195c0de0000eeee';
/** What the screen shows under a name: that VM, in that run, offering every action. */
const shownAs = (vmId: string, run: string | null = null): VmShown => ({ vmId, run, offers: VM_OPS });

beforeEach(() => {
  before.on = false;
  before.fetched.length = 0;
  requestLog.length = 0;
  resetPowerFixtures();
  changeLog.length = 0;
});

/** The flow over the fixture world's computer, with the screen showing win11 as REF. */
async function flowOf(state = 'power-ok', realm?: string) {
  await renderPage(page, { state, path: '/vms?q=win11', ...(realm ? { realm } : {}) });
  const target = snapshot().target as Target;
  const props = (o: Partial<VmFlowOptions> = {}): VmFlowOptions => ({ target, reread: () => undefined, present: new Map([['win11', shownAs(REF.vmId)]]), ...o });
  const hook = renderHook((p: VmFlowOptions) => useVmFlow(p), { initialProps: props() });
  return { ...hook, props, target };
}

describe('a handler kept from an earlier render sends nothing for what the screen no longer shows', () => {
  it('a delete confirm kept from before another VM took the name', async () => {
    const f = await flowOf();
    act(() => { f.result.current.press('delete', REF); });
    expect(f.result.current.ask?.vm.vmId).toBe(REF.vmId);
    const confirm = f.result.current.confirm;
    f.rerender(f.props({ present: new Map([['win11', shownAs(OTHER_ID)]]) }));
    act(() => { confirm(); });
    await settle();
    expect(changeLog).toEqual([]);
  });

  it('a power-off confirm kept from before the row stopped proving its VM (its own read failed: the name is left out)', async () => {
    const f = await flowOf();
    act(() => { f.result.current.press('forceStop', REF); });
    const confirm = f.result.current.confirm;
    f.rerender(f.props({ present: new Map() }));
    act(() => { confirm(); });
    await settle();
    expect(changeLog).toEqual([]);
  });

  it('a delete confirm kept from before another computer was shown', async () => {
    const f = await flowOf();
    act(() => { f.result.current.press('delete', REF); });
    const confirm = f.result.current.confirm;
    const other: Target = { project: f.target.project, container: { id: 'c0a7150000000000000000ff' } };
    f.rerender(f.props({ target: other }));
    act(() => { confirm(); });
    await settle();
    expect(changeLog).toEqual([]);
  });

  it('a press that sends at once (shut down), kept from before another VM took the name', async () => {
    const f = await flowOf();
    const press = f.result.current.press;
    f.rerender(f.props({ present: new Map([['win11', shownAs(OTHER_ID)]]) }));
    act(() => { press('stop', REF); });
    await settle();
    expect(changeLog).toEqual([]);
    expect(f.result.current.ask).toBeNull();
  });

  it('the same press and confirm, made by the current render, still send once', async () => {
    const f = await flowOf();
    act(() => { f.result.current.press('delete', REF); });
    act(() => { f.result.current.confirm(); });
    await act(async () => { await settle(); });
    expect(changeLog).toEqual([{ op: 'delete', name: 'win11' }]);
  });
});

describe('Check again of a start whose answer was lost', () => {
  it('takes only an answer to a read sent after the change: an answer that was already on its way proves nothing', async () => {
    const f = await flowOf('power-lost');
    act(() => { f.result.current.press('start', REF); });
    await waitFor(() => expect(f.result.current.allHeld).toHaveLength(1), { timeout: 10000 });
    before.on = true;
    const h = f.result.current.allHeld[0]!;
    let proved = true;
    await act(async () => { proved = await f.result.current.check(h); });
    expect(proved).toBe(false);
    expect(heldChanges(VM_LOCK)).toHaveLength(1);
    expect(changeLog).toEqual([{ op: 'start', name: 'win11' }]);
  });
});

describe('a confirm is bound to the run and the actions the screen shows', () => {
  it('a power-off confirm kept from before the VM was started again (same id, a new run) sends nothing', async () => {
    const f = await flowOf();
    act(() => { f.result.current.press('forceStop', REF); });
    const confirm = f.result.current.confirm;
    f.rerender(f.props({ present: new Map([['win11', shownAs(REF.vmId, 'a1b2c3d4000000aa')]]) }));
    act(() => { confirm(); });
    await settle();
    expect(changeLog).toEqual([]);
  });

  it('a reset confirm kept from before the VM\'s state stopped offering a reset sends nothing', async () => {
    const f = await flowOf();
    act(() => { f.result.current.press('reset', REF); });
    const confirm = f.result.current.confirm;
    f.rerender(f.props({ present: new Map([['win11', { vmId: REF.vmId, run: null, offers: ['start', 'delete'] }]]) }));
    act(() => { confirm(); });
    await settle();
    expect(changeLog).toEqual([]);
  });
});

describe('Check again reads the hold it shows, on the computer it was sent to', () => {
  it('a delete hold stopped tracking (another tab) while its check was due is never taken as proved: no completion runs', async () => {
    const onDone = vi.fn();
    const f = await flowOf('power-lost-applied');
    f.rerender(f.props({ onDone }));
    act(() => { f.result.current.press('delete', REF); });
    act(() => { f.result.current.confirm(); });
    await waitFor(() => expect(f.result.current.allHeld).toHaveLength(1), { timeout: 10000 });
    const h = f.result.current.allHeld[0]!;
    // Another tab's Stop tracking of exactly this hold, before this tab's Check again reads.
    await act(async () => { await vmChange.delete.dismiss({ target: f.target, vmId: REF.vmId, name: 'win11', run: null }, h.hold!); });
    let proved = true;
    await act(async () => { proved = await f.result.current.check(h); });
    expect(proved).toBe(false);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('a delete proved by Check again after its screen unmounted calls no completion (the person may be on another VM)', async () => {
    const onDone = vi.fn();
    const f = await flowOf('power-lost-applied');
    f.rerender(f.props({ onDone }));
    act(() => { f.result.current.press('delete', REF); });
    act(() => { f.result.current.confirm(); });
    await waitFor(() => expect(f.result.current.allHeld).toHaveLength(1), { timeout: 10000 });
    const h = f.result.current.allHeld[0]!;
    const check = f.result.current.check;
    // The person leaves the detail screen; the hold's Check again (kept by another part) proves the delete later.
    f.unmount();
    let proved = false;
    await act(async () => { proved = await check(h); });
    expect(proved).toBe(true);
    expect(onDone).not.toHaveBeenCalled();
  }, 60000);

  it('a start held on this computer is read and proved there after core shows another computer with the same VMs', async () => {
    const onDone = vi.fn();
    const f = await flowOf('power-two-lost-applied', 'all');
    f.rerender(f.props({ onDone }));
    act(() => { f.result.current.press('start', REF); });
    await waitFor(() => expect(f.result.current.allHeld).toHaveLength(1), { timeout: 10000 });
    const h = f.result.current.allHeld[0]!;
    const atlas = f.target.container.id;
    expect(h.target?.container.id).toBe(atlas);
    // Core itself shows granite now (its default target for every read that names none), and so does the screen.
    const g = fixtureWorld.computer('granite');
    const other: Target = { project: { id: g.project_id }, container: { id: g.id, server_name: g.server_name } };
    expect(other.container.id).not.toBe(atlas);
    act(() => { setTarget(other); });
    f.rerender(f.props({ target: other, onDone }));
    requestLog.length = 0;
    let proved = false;
    await act(async () => { proved = await f.result.current.check(h); });
    expect(proved).toBe(true);
    // The check read the computer the start went to, never the one shown now (both answer the same VMs).
    const reads = requestLog.filter((r) => r.route === 'vm' && r.path.endsWith('/vms/win11'));
    expect(reads.length).toBeGreaterThan(0);
    expect(new Set(reads.map((r) => r.target))).toEqual(new Set([atlas]));
    expect(heldChanges(VM_LOCK)).toEqual([]);
    expect(changeLog).toEqual([{ op: 'start', name: 'win11' }]);
    // The completion names the computer the change went to, so a screen on granite does not act on it.
    expect(onDone).toHaveBeenCalledWith('start', { vmId: REF.vmId, name: 'win11' }, h.target);
  }, 60000);

  it('a settings save answered after core shows another computer reads the VM again on the computer it was saved on', async () => {
    await renderPage(page, { state: 'settings-saved', path: '/vms?q=win11' });
    const target = snapshot().target as Target;
    const hook = renderHook(() => useVmChanges(target, { name: 'win11', vmId: REF.vmId }));
    const other: Target = { project: target.project, container: { id: 'c0a7150000000000000000ff' } };
    before.fetched.length = 0;
    act(() => { expect(hook.result.current.update('settings', { vcpus: 3 })).toBe(true); });
    act(() => { setTarget(other); });
    await waitFor(() => expect(hook.result.current.sending).toBeNull(), { timeout: 10000 });
    await waitFor(() => expect(before.fetched).toContainEqual({ name: 'win11', target }), { timeout: 10000 });
    expect(before.fetched).not.toContainEqual('win11');
  });
});

describe('a confirm acts only on a run and an action the reads name now', () => {
  it('a reset confirm whose reads name no run sends nothing (two missing runs are not the same run)', async () => {
    const f = await flowOf();
    act(() => { f.result.current.press('reset', REF); });
    act(() => { f.result.current.confirm(); });
    await settle();
    expect(changeLog).toEqual([]);
  });

  it('a power-off confirm kept from before the screen lost its read of the VM (no read to tell) sends nothing', async () => {
    const f = await flowOf();
    act(() => { f.result.current.press('forceStop', REF); });
    expect(f.result.current.ask?.op).toBe('forceStop');
    const confirm = f.result.current.confirm;
    f.rerender(f.props({ present: undefined }));
    act(() => { confirm(); });
    await settle();
    expect(changeLog).toEqual([]);
  });

  it('a delete confirm kept from before the VM was started elsewhere (same id, now running) sends nothing', async () => {
    const f = await flowOf();
    const stopped = shownOf({ vmId: REF.vmId, run: null, monitorStalled: false }, 'stopped');
    f.rerender(f.props({ present: new Map([['win11', stopped]]) }));
    act(() => { f.result.current.press('delete', REF); });
    expect(f.result.current.ask?.op).toBe('delete');
    const confirm = f.result.current.confirm;
    f.rerender(f.props({ present: new Map([['win11', shownOf({ vmId: REF.vmId, run: null, monitorStalled: false }, 'running')]]) }));
    act(() => { confirm(); });
    await settle();
    expect(changeLog).toEqual([]);
  });

  it('a reset confirm kept from before one read said Paused (same VM, same run, the other read still Running) sends nothing', async () => {
    const RUN = 'a1b2c3d400000001';
    const ref = { ...REF, run: RUN };
    const vm = { vmId: REF.vmId, run: RUN, monitorStalled: false };
    const f = await flowOf();
    f.rerender(f.props({ present: new Map([['win11', shownByBoth(vm, 'running', 'running')]]) }));
    act(() => { f.result.current.press('reset', ref); });
    expect(f.result.current.ask?.op).toBe('reset');
    const confirm = f.result.current.confirm;
    // The list moved first (the table's case), then the VM's own read alone (the detail screen's case): either withdraws it.
    expect(shownByBoth(vm, 'running', 'paused')).toBeNull();
    expect(shownByBoth(vm, 'paused', 'running')).toBeNull();
    f.rerender(f.props({ present: new Map([['win11', shownByBoth(vm, 'running', 'paused')]]) }));
    act(() => { confirm(); });
    await settle();
    expect(changeLog).toEqual([]);
    // With no list answer yet, the VM's own read decides alone.
    expect(shownByBoth(vm, 'running', undefined)?.offers).toContain('reset');
  });

  it('what a read offers: no delete for a VM that runs, no reset or power off of a live VM whose run is not named', () => {
    const vm = (run: string | null) => ({ vmId: REF.vmId, run, monitorStalled: false });
    expect(shownOf(vm('a1b2c3d400000001'), 'running')?.offers).toEqual(['stop', 'pause', 'reset', 'forceStop']);
    expect(shownOf(vm(null), 'running')?.offers).toEqual(['stop', 'pause']);
    expect(shownOf(vm(null), 'starting')?.offers).toEqual([]);
    // A VM whose run failed may name no run, and is still powered off; it does not run, so it is deleted too.
    expect(shownOf(vm(null), 'runFailed')?.offers).toEqual(['start', 'forceStop', 'delete']);
    expect(stillShown(shownAs(REF.vmId), 'reset', REF)).toBe(false);
    expect(stillShown(shownAs(REF.vmId, 'a1b2c3d400000001'), 'reset', { ...REF, run: 'a1b2c3d400000001' })).toBe(true);
  });

  it('a proved delete leaves a screen alone unless it shows that computer and that VM', () => {
    const atlas: Target = { project: { id: 'p1' }, container: { id: 'c1' } };
    const granite: Target = { project: { id: 'p1' }, container: { id: 'c2' } };
    const v = { vmId: REF.vmId, name: 'win11' };
    const gone: { name: string; vmId: string }[] = [];
    expect(deletedHere('delete', v, atlas, { name: 'win11', shown: null, target: atlas, listed: gone })).toBe(true);
    expect(deletedHere('delete', v, atlas, { name: 'win11', shown: { vmId: REF.vmId }, target: atlas, listed: undefined })).toBe(true);
    expect(deletedHere('delete', v, atlas, { name: 'win11', shown: null, target: granite, listed: gone })).toBe(false);
    expect(deletedHere('delete', v, atlas, { name: 'win11', shown: { vmId: OTHER_ID }, target: atlas, listed: gone })).toBe(false);
    expect(deletedHere('stop', v, atlas, { name: 'win11', shown: null, target: atlas, listed: gone })).toBe(false);
  });

  it('a proved delete stays put while a replacement holds the name: listed under another id, its own read still out', () => {
    const atlas: Target = { project: { id: 'p1' }, container: { id: 'c1' } };
    const v = { vmId: REF.vmId, name: 'win11' };
    const replaced = [{ name: 'win11', vmId: OTHER_ID }];
    // The replacement's detail read has not answered (nothing shown): the list names it, so the screen is its now.
    expect(deletedHere('delete', v, atlas, { name: 'win11', shown: null, target: atlas, listed: replaced })).toBe(false);
    // A listed row under the name whose id the list does not give may be the replacement: the screen stays too.
    expect(deletedHere('delete', v, atlas, { name: 'win11', shown: null, target: atlas, listed: [{ name: 'win11', vmId: null }] })).toBe(false);
    // The old VM's read still on screen while the list already gives the name to the replacement.
    expect(deletedHere('delete', v, atlas, { name: 'win11', shown: { vmId: REF.vmId }, target: atlas, listed: replaced })).toBe(false);
    // Neither read can tell (no VM read on screen, the list unread or failed): nothing moves.
    expect(deletedHere('delete', v, atlas, { name: 'win11', shown: null, target: atlas, listed: undefined })).toBe(false);
  });
});
