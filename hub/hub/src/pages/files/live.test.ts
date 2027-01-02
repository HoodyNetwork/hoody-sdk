// live.test.ts: the folder shown hears of changes other programs make. What is asked of the watch program, and that every way it
// can say no ends quietly and leaves no watcher behind.
import type * as Core from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetOldWatchers, unwatchRoute, watchFolder, watchRoute } from './live';

type Target = Core.Target;
type StreamInput = Parameters<typeof Core.stream>[1];
type Ask =(route: unknown, input: { body?: Record<string, unknown>; params?: { id: string } }) => Promise<unknown>;
const io = vi.hoisted(() => ({ api: null as unknown, streams: [] as unknown[], refuse: false }));
vi.mock('@core', async (real) => ({
  ...(await real<typeof Core>()),
  api: (route: unknown, input: never) => (io.api as Ask)(route, input),
  stream: (_route: unknown, input: StreamInput) => {
    io.streams.push(input);
    input.signal?.addEventListener('abort', () => input.onState?.({ state: 'closed', reason: 'aborted' }));
    return { ...(io.refuse ? { refused: 'STALE' } : {}), close: () => {} };
  },
}));

const at = (c: string): Target => ({ project: { id: 'p1' }, container: { id: c, server_name: 's1' } }) as Target;
const idOf = (n: number) => `0b0c7a52-6b5c-4f0e-9d0a-0d5a3f5f1c0${n}`;
let made: Record<string, unknown>[] = [];
let deleted: string[] = [];
let answer: () => unknown = () => ({});
let changed = vi.fn<() => void>();
let stops: (() => void)[] = [];
let ended = new Set<number>();
const streams = () => io.streams as StreamInput[];
const run = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const watch = (c: string, hear: () => void = changed) => { const stop = watchFolder(at(c), '/home/ada', hear); stops.push(stop); return stop; };
const refusal = (status: number) => () => { throw Object.assign(new Error('no'), { status }); };
const isOpen = (n: number) => streams()[n]!.onState!({ state: 'open', status: 200 });

beforeEach(() => {
  vi.useFakeTimers();
  forgetOldWatchers();
  io.refuse = false;
  made = []; deleted = []; stops = []; ended = new Set(); io.streams.length = 0;
  changed = vi.fn<() => void>();
  answer = () => ({ id: idOf(made.length), config: { idle_timeout_ms: 60_000 } });
  io.api = async (route: unknown, input: { body: Record<string, unknown>; params: { id: string } }) => {
    if (route === watchRoute) { made.push(input.body); return answer(); }
    if (route === unwatchRoute) deleted.push(input.params.id);
    return {};
  };
});
afterEach(async () => { for (const stop of stops) stop(); await run(0); vi.useRealTimers(); });

describe('the folder shown is watched', () => {
  it('one watcher for this folder alone, which ends by itself; many changes are one call', async () => {
    watch('c1');
    await run(1_000);
    expect(made).toEqual([expect.objectContaining({ paths: ['/home/ada'], recursive: false, ignore_dirs: [], idle_timeout_ms: 60_000 })]);
    isOpen(0);
    await run(600);
    expect(changed).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 50; i++) streams()[0]!.onEvent('created', '{}', String(i));
    await run(600);
    expect(changed).toHaveBeenCalledTimes(2);
    await run(10_000);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('two panes on one folder share it; it goes with the last of them', async () => {
    const second = vi.fn<() => void>();
    const first = watch('c2');
    const other = watch('c2', second);
    await run(1_000);
    isOpen(0);
    await run(600);
    expect([made.length, changed.mock.calls.length, second.mock.calls.length]).toEqual([1, 1, 1]);
    first();
    first();
    streams()[0]!.onEvent('removed', '{}', '1');
    await run(600);
    expect([changed.mock.calls.length, second.mock.calls.length, deleted.length]).toEqual([1, 2, 0]);
    other();
    await run(10);
    expect(deleted).toEqual([idOf(1)]);
  });

  it('a folder only passed through makes none', async () => {
    watch('c3')();
    await run(60_000);
    expect([made.length, deleted.length]).toEqual([0, 0]);
  });

  it('a break: a new watcher after a while, and one call, since what happened meanwhile is not known', async () => {
    watch('c4');
    await run(1_000);
    isOpen(0);
    await run(600);
    streams()[0]!.onState!({ state: 'closed', reason: 'network' });
    await run(1_000);
    expect(made).toHaveLength(1);
    await run(1_100);
    expect(made).toHaveLength(2);
    // The one before holds no place meanwhile.
    expect(deleted).toEqual([idOf(1)]);
    isOpen(1);
    await run(600);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('let go: the stream is closed, the watcher deleted, and nothing is called or made any more', async () => {
    const stop = watch('c5');
    await run(1_000);
    isOpen(0);
    stop();
    await run(60_000);
    expect(streams()[0]!.signal!.aborted).toBe(true);
    expect([changed.mock.calls.length, made.length, deleted]).toEqual([0, 1, [idOf(1)]]);
  });
});

describe('a watch program that says no', () => {
  it('refuses the option: after three folders not asked again for that computer', async () => {
    answer = refusal(400);
    for (let i = 0; i < 5; i++) { const stop = watch('c6'); await run(20_000); stop(); }
    expect([made.length, streams().length, deleted.length]).toEqual([3, 0, 0]);
  });

  it('refuses folders that are gone: a program that knows the option is asked for the next one', async () => {
    watch('c11')();
    const first = watch('c11');
    await run(1_000);
    first();
    answer = refusal(400);
    for (let i = 0; i < 5; i++) { const stop = watch('c11'); await run(1_000); stop(); }
    answer = () => ({ id: idOf(7), config: { idle_timeout_ms: 60_000 } });
    watch('c11');
    await run(1_000);
    expect([made.length, streams().length]).toEqual([7, 2]);
  });

  it('makes a watcher without the option: it is deleted at once, and no other is made', async () => {
    answer = () => ({ id: idOf(1), config: {} });
    const stop = watch('c7');
    await run(1_000);
    expect(deleted).toEqual([idOf(1)]);
    stop();
    watch('c7');
    await run(60_000);
    expect([made.length, streams().length, deleted]).toEqual([1, 0, [idOf(1)]]);
  });

  it.each([['without', {}], ['with', { idle_timeout_ms: 60_000 }]])('a watcher %s the option whose answer comes after the folder was left is deleted', async (_, config) => {
    let give: (v: unknown) => void = () => {};
    answer = () => new Promise((done) => { give = done; });
    const stop = watch('c8');
    await run(1_000);
    stop();
    give({ id: idOf(1), config });
    await run(10);
    expect([deleted, streams().length]).toEqual([[idOf(1)], 0]);
  });

  it('has no place free: quiet, and the next folder asks anew', async () => {
    answer = refusal(409);
    const stop = watch('c9');
    await run(60_000);
    expect(made).toHaveLength(1);
    stop();
    watch('c9');
    await run(1_000);
    expect(made).toHaveLength(2);
    expect(changed).not.toHaveBeenCalled();
  });

  it('does not answer now: asked again, less and less often', async () => {
    answer = refusal(503);
    watch('c10');
    await run(60_000);
    expect(made.length).toBeGreaterThan(2);
    expect(made.length).toBeLessThan(7);
  });

  it('a line that opens and ends at once, each time: asked less and less often', async () => {
    watch('c1');
    await run(1_000);
    for (let n = 0; n < 40; n++) {
      const last = streams().length - 1;
      if (last >= 0 && !ended.has(last)) { ended.add(last); isOpen(last); streams()[last]!.onState!({ state: 'closed', reason: 'network' }); }
      await run(2_500);
    }
    // 100 s: after 2, 5, 15, 30 and 30 s.
    expect(made.length).toBeLessThanOrEqual(6);
  });

  it('a silent line ends, and a stream that was not sent leaves no watcher', async () => {
    watch('c1');
    await run(1_000);
    expect(streams()[0]!.idleMs).toBe(30_000);
    io.refuse = true;
    watch('c2');
    await run(1_000);
    expect(made).toHaveLength(2);
    expect(deleted).toEqual([idOf(2)]);
  });

  it('the computer moved to another server: a watcher there', async () => {
    watch('c1');
    await run(1_000);
    const moved = { project: { id: 'p1' }, container: { id: 'c1', server_name: 's2' } } as Target;
    stops.push(watchFolder(moved, '/home/ada', changed));
    await run(1_000);
    expect(made).toHaveLength(2);
  });
});
