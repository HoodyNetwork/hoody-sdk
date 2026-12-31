// Vitest: the words of a starting Docker image belong to one computer and one start: another computer and back, a list that
// answers late, a new start.
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Target } from '@core';
import type { Model, Row } from '../logic';
import { usePhases } from './phase';

const world = vi.hoisted(() => ({ log: '', reads: 0, runs: true as boolean | null }));
vi.mock('@core', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  api: vi.fn(async (_route: unknown, input: { scrub?: (a: unknown) => void }) => {
    world.reads += 1;
    input.scrub?.({ success: true, logs: world.log });
  }),
}));
vi.mock('../runwin/docker/reads', () => ({ dockerRuns: async () => world.runs }));

const START = 'Docker starts db.\n';
const LOADS = `${START}Unable to find image 'postgres:17' locally\n`;
const on = (id: string) => ({ container: { id } }) as unknown as Target;
const list = (up: number | null): Model => ({
  rows: up === null ? [] : [{ key: 'prog:1', id: 1, name: 'db', scope: 'yours', state: 'running', range: null, up, attention: false }],
  counts: { attention: 0 },
}) as unknown as Model;
const A = on('a');
const B = on('b');
const stateOf = (m: Model | null): Row | undefined => m?.rows[0];
const settle = () => act(async () => { await new Promise((r) => { setTimeout(r, 30); }); });
const hook = (m: Model, target: Target) => renderHook((p: { m: Model; target: Target }) => usePhases(p.m, p.target), { initialProps: { m, target } });

describe('the words of a starting Docker image', () => {
  beforeEach(() => Object.assign(world, { log: '', reads: 0, runs: true }));

  it('are gone after another computer and back, when it runs by then', async () => {
    world.log = LOADS;
    const h = hook(list(5), A);
    await waitFor(() => expect(stateOf(h.result.current)?.downloading).toBe(true));
    h.rerender({ m: list(null), target: B });
    await settle();
    world.log = START;
    h.rerender({ m: list(20), target: A });
    await settle();
    expect(stateOf(h.result.current)).toMatchObject({ state: 'running', up: 20 });
  });

  it('a list that answers late does not take Running away when Docker is silent', async () => {
    world.log = START;
    const h = hook(list(100), A);
    await settle();
    expect(world.reads).toBe(1);
    world.runs = null;
    h.rerender({ m: list(94), target: A });
    await settle();
    expect(world.reads).toBe(2);
    expect(stateOf(h.result.current)?.state).toBe('running');
  });

  it('a new start is looked at again, also one that is as long ago as the last list said', async () => {
    world.log = START;
    const h = hook(list(100), A);
    await settle();
    expect(stateOf(h.result.current)?.state).toBe('running');
    world.log = LOADS;
    h.rerender({ m: list(2), target: A });
    await waitFor(() => expect(stateOf(h.result.current)?.downloading).toBe(true));
  });

  it('a new start soon after the last one is not said to run because the last one did', async () => {
    world.log = START;
    const h = hook(list(20), A);
    await settle();
    world.log = LOADS;
    h.rerender({ m: list(10), target: A });
    await waitFor(() => expect(stateOf(h.result.current)?.downloading).toBe(true));
    // Its download ends, and Docker does not say whether it runs.
    world.log = START;
    world.runs = null;
    await waitFor(() => expect(stateOf(h.result.current)?.waits).toBe('unsure'), { timeout: 8000 });
  }, 20000);

  it('Docker does not say: Starting in the first minute only, then Running with that note', async () => {
    world.log = START;
    world.runs = null;
    const h = hook(list(20), A);
    await waitFor(() => expect(stateOf(h.result.current)).toMatchObject({ state: 'starting', waits: 'unsure' }));
    const old = hook(list(300), B);
    await waitFor(() => expect(stateOf(old.result.current)).toMatchObject({ state: 'running', up: 300, waits: 'unsure' }));
    // A list that answers late makes it look younger than a minute: still Running, also once it was read again.
    const near = hook(list(62), on('e'));
    await waitFor(() => expect(stateOf(near.result.current)).toMatchObject({ state: 'running', waits: 'unsure' }));
    near.rerender({ m: list(54), target: on('e') });
    expect(stateOf(near.result.current)?.state).toBe('running');
    await settle();
    expect(stateOf(near.result.current)).toMatchObject({ state: 'running', waits: 'unsure' });
    // Started again: that the last start was up long enough says nothing of this one.
    old.rerender({ m: list(1), target: B });
    expect(stateOf(old.result.current)?.state).toBe('starting');
    await settle();
    expect(stateOf(old.result.current)).toMatchObject({ state: 'starting', waits: 'unsure' });
    // Docker answers that the container does not run: that is said, however long ago the start was.
    world.runs = false;
    const down = hook(list(300), on('d'));
    await waitFor(() => expect(stateOf(down.result.current)).toMatchObject({ state: 'starting', waits: 'image' }));
  });

  it('one started a moment ago is starting until its log was read; one that is up for minutes keeps Running', async () => {
    let give = (): void => undefined;
    const seen = await import('@core');
    vi.mocked(seen.api).mockImplementationOnce((async (_r: unknown, input: { scrub?: (a: unknown) => void }) => {
      await new Promise<void>((r) => { give = r; });
      input.scrub?.({ success: true, logs: 'listening on 3000\n' });
    }) as never);
    const h = hook(list(20), A);
    // From the first picture on, not only after a moment.
    expect(stateOf(h.result.current)).toMatchObject({ state: 'starting' });
    await settle();
    expect(stateOf(h.result.current)).toMatchObject({ state: 'starting' });
    expect(stateOf(h.result.current)?.waits).toBeUndefined();
    give();
    // No Docker image: the daemon's word, from its first read on.
    await settle();
    expect(stateOf(h.result.current)?.state).toBe('running');
    // A list that answers late makes it look younger: it was read already.
    h.rerender({ m: list(12), target: A });
    expect(stateOf(h.result.current)?.state).toBe('running');
    await settle();
    // One that wrote nothing yet may still say that its image downloads.
    world.log = '';
    const fresh = hook(list(1), on('c'));
    await settle();
    expect(stateOf(fresh.result.current)?.state).toBe('starting');
    const old = hook(list(300), B);
    expect(stateOf(old.result.current)?.state).toBe('running');
  });

  it('one that still downloads after an hour keeps its word; one first seen then is not asked', async () => {
    world.log = LOADS;
    const h = hook(list(3595), A);
    await waitFor(() => expect(stateOf(h.result.current)?.downloading).toBe(true));
    h.rerender({ m: list(3610), target: A });
    await settle();
    expect(stateOf(h.result.current)?.downloading).toBe(true);
    const reads = world.reads;
    const late = hook(list(3700), B);
    await settle();
    expect(world.reads).toBe(reads);
    expect(stateOf(late.result.current)?.state).toBe('running');
  });
});
