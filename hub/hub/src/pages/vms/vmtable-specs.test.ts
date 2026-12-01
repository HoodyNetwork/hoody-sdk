// Vitest: the VM list's settings columns (parts/VmTable.tsx specsOf) show a VM's memory, CPUs, disk, screen and ports
// only from that VM's own read: a read about another VM under the same name (one replaced since) fills nothing.
import { act, renderPage, screen, waitFor, within } from '@app/testing';
import type * as Kit from '@kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VmRead } from './data';
import { FX } from './fixtures';
import { failPowerDetail, replacePowerVm, resetPowerFixtures, restartPowerVm } from './fixtures.power';
import { parseVm, parseVmList, type Vm, type VmRow } from './logic';
import page from './page';
import { isStalled, specFor, specsOf, stalledOf } from './parts/VmTable';
import strings from './strings.en.json';

const win11 = FX.VMS.details.find((d) => d.name === 'win11')!;
const vm = (over: Record<string, unknown> = {}): Vm => parseVm({ ...win11, ...over })!;
const row = (vmId: unknown): VmRow => parseVmList([{ name: 'win11', ...(vmId === undefined ? {} : { vm_id: vmId }), phase: 'committed', state: 'Stopped' }])![0]!;
const read = (v: Vm | undefined, o: Partial<VmRead> = {}): VmRead => ({ vm: v, loading: false, missing: false, failed: false, error: undefined, fetching: false, retry: () => undefined, ...o });
const OTHER = '0195c0de0000eeee';

// A probe in the table's commit: the state pill's layout effect runs once the commit's DOM changes are made and before
// any passive effect (the table's update of what its cells hold runs in one), so it sees what that commit drew.
const probe = vi.hoisted(() => ({ on: null as null | (() => void) }));
vi.mock('@kit', async (orig) => {
  const m = await orig<typeof Kit>();
  const { createElement, useLayoutEffect } = await import('react');
  const StatusPill = (p: Parameters<typeof m.StatusPill>[0]) => {
    useLayoutEffect(() => { probe.on?.(); });
    return createElement(m.StatusPill, p);
  };
  return { ...m, StatusPill };
});

describe('the settings columns', () => {
  it('fill from the row\'s own read when it names the same VM', () => {
    const v = vm();
    expect(specsOf([row(win11.vm_id)], new Map([['win11', read(v)]])).get('win11')).toEqual({ vmId: win11.vm_id, spec: v.spec });
  });

  it('stay empty while the read is about the VM the name held before (another id)', () => {
    expect(specsOf([row(OTHER)], new Map([['win11', read(vm())]])).size).toBe(0);
  });

  it('stay empty for a failed read, a "not there" read with an older answer kept, and a row with no id', () => {
    expect(specsOf([row(win11.vm_id)], new Map([['win11', read(vm(), { failed: true })]])).size).toBe(0);
    expect(specsOf([row(win11.vm_id)], new Map([['win11', read(vm(), { missing: true })]])).size).toBe(0);
    expect(specsOf([row(undefined)], new Map([['win11', read(vm())]])).size).toBe(0);
  });

  it('a row renders only the settings read for its own VM: the name\'s last VM\'s are never drawn for a replacement', () => {
    const v = vm();
    // What the cells hold from the last read, for the VM the name held then.
    const kept = specsOf([row(win11.vm_id)], new Map([['win11', read(v)]]));
    expect(specFor(kept, row(win11.vm_id))).toBe(v.spec);
    // The list now gives the name to another VM; its own read has not answered (the detail is held back), so the cells
    // judge at render and stay empty, before any later update of what they hold.
    expect(specFor(kept, row(OTHER))).toBeUndefined();
    expect(specFor(kept, row(undefined))).toBeUndefined();
  });
});

describe('the rendered table', () => {
  afterEach(() => { resetPowerFixtures(); probe.on = null; });

  it('a replacement row draws no hardware of the VM the name held before, from the commit that shows it', async () => {
    restartPowerVm('win11');
    const r = await renderPage(page, { state: 'power-ok', path: '/vms' });
    const header = (await screen.findAllByRole('columnheader')).map((h) => h.textContent ?? '');
    const at = (name: string) => header.findIndex((h) => h.includes(name));
    const [stateAt, memAt] = [at(strings['list.col.state']), at(strings['list.col.memory'])];
    expect(stateAt).toBeGreaterThanOrEqual(0);
    expect(memAt).toBeGreaterThanOrEqual(0);
    const cells = () => {
      const row = screen.queryAllByRole('row').find((x) => within(x).queryByText('win11'));
      const c = row ? within(row).queryAllByRole('cell') : [];
      return { state: c[stateAt]?.textContent ?? '', memory: c[memAt]?.textContent ?? '' };
    };
    // win11's own read answered: its memory is drawn.
    await waitFor(() => { expect(cells().state).toContain(strings['state.running']); expect(cells().memory).not.toBe('—'); }, { timeout: 10000 });
    // Someone deletes it and makes another (stopped) under the name; the new VM's own read fails, so it has no settings.
    failPowerDetail('win11', 'down');
    replacePowerVm('win11');
    // Every commit that draws the row Stopped (the replacement) is checked as drawn: its memory cell is already a dash
    // (a fact not read), never the last VM's memory.
    const seen: string[] = [];
    probe.on = () => { const c = cells(); if (c.state.includes(strings['state.stopped'])) seen.push(c.memory); };
    await act(async () => { await r.queryClient.refetchQueries(); });
    await waitFor(() => expect(cells().state).toContain(strings['state.stopped']), { timeout: 10000 });
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.filter((m) => m !== '—')).toEqual([]);
  }, 30000);
});

describe('"Not answering"', () => {
  afterEach(() => { resetPowerFixtures(); probe.on = null; });
  const stuckRow = (vmId: string, state: string): VmRow => parseVmList([{ name: 'win11', vm_id: vmId, phase: 'committed', state }])![0]!;
  const stalledRead = (state: string) => read(vm({ state, monitor_stalled: true }));

  it('is about the VM the row is now (its id) and only while the list says it runs; never while the list read failed', () => {
    const ID = String(win11.vm_id);
    const verdict = stalledOf([stuckRow(ID, 'Running')], new Map([['win11', stalledRead('Running')]]));
    expect([...verdict]).toEqual([['win11', ID]]);
    expect(isStalled(verdict, stuckRow(ID, 'Running'), false)).toBe(true);
    // A VM replaced under the name, and the same VM the list now says stopped: their own state from the first render.
    expect(isStalled(verdict, stuckRow(OTHER, 'Running'), false)).toBe(false);
    expect(isStalled(verdict, stuckRow(ID, 'Stopped'), false)).toBe(false);
    expect(isStalled(verdict, stuckRow(ID, 'Running'), true)).toBe(false);
  });

  it('is not kept for a row whose own read gives it another state than the list', () => {
    expect(stalledOf([stuckRow(String(win11.vm_id), 'Running')], new Map([['win11', stalledRead('Paused')]])).size).toBe(0);
  });

  it('a stalled VM replaced under its name: no commit draws the replacement "Not answering"', async () => {
    const r = await renderPage(page, { state: 'power-ok', path: '/vms?q=stuck' });
    const header = (await screen.findAllByRole('columnheader', undefined, { timeout: 10000 })).map((h) => h.textContent ?? '');
    const at = (name: string) => header.findIndex((h) => h.includes(name));
    const [stateAt, memAt] = [at(strings['list.col.state']), at(strings['list.col.memory'])];
    const cells = () => {
      const row = screen.queryAllByRole('row').find((x) => within(x).queryByText('stuck'));
      const c = row ? within(row).queryAllByRole('cell') : [];
      return { state: c[stateAt]?.textContent ?? '', memory: c[memAt]?.textContent ?? '' };
    };
    await waitFor(() => { expect(cells().state).toContain(strings['state.stalled']); expect(cells().memory).not.toBe('—'); }, { timeout: 10000 });
    replacePowerVm('stuck');
    const seen: { state: string; memory: string }[] = [];
    probe.on = () => { seen.push(cells()); };
    await act(async () => { await r.queryClient.refetchQueries(); });
    await waitFor(() => expect(cells().state).toContain(strings['state.stopped']), { timeout: 10000 });
    probe.on = null;
    expect(seen.length).toBeGreaterThan(0);
    // The replacement (no settings read for its id yet: memory "—") is never drawn as the old VM's "Not answering".
    expect(seen.filter((c) => c.state.includes(strings['state.stalled']) && c.memory === '—')).toEqual([]);
  }, 30000);
});
