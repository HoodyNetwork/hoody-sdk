// drawn: how often React draws, who subscribes and what a resting place (Activity) shows exist only in drawn places
// oneSubscription.test.tsx: many places that show the same reads of many computers cost as much as one place, counted.
import { QueryClient, QueryClientProvider, type QueryObserverOptions } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import { Activity, StrictMode, memo, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLD_MS, answerTimes, useOneSubscription, type Rows } from './oneSubscription';
import { FAILING_POLL_MS, slowerAfter } from './source';

let client: QueryClient;
let asked: string[];
let drawn: Record<string, number>;
let answer: (id: string) => Promise<unknown>;
const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const ids = (n: number, from = 0) => Array.from({ length: n }, (_, i) => 'c' + (i + from));
const optionsOf = (id: string, enabled: boolean): QueryObserverOptions => ({
  queryKey: ['list', id], enabled, staleTime: 15_000, refetchInterval: enabled ? 30_000 : false, retryOnMount: false,
  queryFn: ({ signal }) => { asked.push(id); signal.addEventListener('abort', () => asked.push('off ' + id)); return answer(id); },
});
let seen: Record<string, readonly unknown[]>;
function Place({ name, of, enabled = true }: { name: string; of: readonly string[]; enabled?: boolean }) {
  const rows = useOneSubscription(JSON.stringify([enabled, of]), () => of.map((id) => optionsOf(id, enabled)));
  drawn[name] = (drawn[name] ?? 0) + 1;
  seen[name] = rows.map((r) => r.data);
  return null;
}
const observers = () => client.getQueryCache().getAll().reduce((n, q) => n + q.observers.length, 0);
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  asked = []; drawn = {}; seen = {};
  answer = (id) => Promise.resolve('of ' + id);
});
afterEach(() => { cleanup(); client.clear(); vi.useRealTimers(); });

describe('useOneSubscription', () => {
  it('twelve places over 100 computers: one observer and one request per computer; the last place that leaves ends them', async () => {
    const all = ids(100), names = ids(12).map((n) => 'place ' + n);
    const { unmount } = render(<>{names.map((n) => <Place key={n} name={n} of={all} />)}</>, { wrapper: wrap });
    await pass(1_000);
    expect(observers()).toBe(100);
    expect(asked).toHaveLength(100);
    for (const n of names) expect(seen[n]).toEqual(all.map((id) => 'of ' + id));
    unmount();
    await pass(0);
    expect(observers()).toBe(0);
  });

  it('100 answers that come one by one are drawn together, not one by one', async () => {
    answer = (id) => new Promise((r) => { setTimeout(() => r('of ' + id), 10 * Number(id.slice(1))); });
    render(<Place name="a" of={ids(100)} />, { wrapper: wrap });
    await pass(2_000);
    expect(seen.a!.every(Boolean)).toBe(true);
    expect(drawn.a).toBeLessThanOrEqual(3 + Math.ceil(1_000 / HOLD_MS));
  });

  it('a few reads are drawn at each answer', async () => {
    answer = (id) => new Promise((r) => { setTimeout(() => r('of ' + id), 10 * Number(id.slice(1))); });
    render(<Place name="a" of={ids(3)} />, { wrapper: wrap });
    await pass(11);
    expect(seen.a).toEqual(['of c0', 'of c1', undefined]);
  });

  it('one computer more: what is on its way goes on, and the others are not asked again', async () => {
    let done: ((v: unknown) => void)[] = [];
    answer = (id) => new Promise((r) => { done.push(() => r('of ' + id)); });
    const { rerender } = render(<><Place name="a" of={ids(20)} /><Place name="b" of={ids(20)} /></>, { wrapper: wrap });
    await pass(0);
    rerender(<><Place name="a" of={ids(21)} /><Place name="b" of={ids(21)} /></>);
    await pass(0);
    expect(asked).toEqual(ids(21));
    for (const d of done) d(0);
    // And one step more: it is told with the answers.
    await pass(HOLD_MS + 1);
    expect(seen.a).toHaveLength(21);
    expect(seen.a!.every(Boolean)).toBe(true);
    // Stale by now (15 s), the next poll not due (30 s): only the new one is asked.
    await pass(20_000);
    asked = []; done = [];
    rerender(<><Place name="a" of={ids(22)} /><Place name="b" of={ids(22)} /></>);
    await pass(0);
    expect(asked).toEqual(['c21']);
    expect(observers()).toBe(22);
  });

  it('computers that change more often than the poll do not keep it from asking', async () => {
    const { rerender } = render(<Place name="a" of={ids(20)} />, { wrapper: wrap });
    await pass(0);
    for (let i = 1; i <= 6; i++) { await pass(10_000); rerender(<Place name="a" of={ids(20 + i)} />); }
    await pass(0);
    expect(asked.filter((id) => id === 'c0').length).toBeGreaterThanOrEqual(2);
  });

  it('a place that comes later asks for what is stale, once; one that only looks asks nothing', async () => {
    const { rerender } = render(<Place name="a" of={ids(5)} />, { wrapper: wrap });
    await pass(20_000);
    asked = [];
    rerender(<><Place name="a" of={ids(5)} /><Place name="looks" of={ids(5)} enabled={false} /></>);
    await pass(0);
    expect(asked).toEqual([]);
    expect(seen.looks).toEqual(ids(5).map((id) => 'of ' + id));
    rerender(<><Place name="a" of={ids(5)} /><Place name="looks" of={ids(5)} enabled={false} /><Place name="b" of={ids(5)} /></>);
    await pass(0);
    expect(asked).toEqual(ids(5));
  });

  it('a cleared cache is read anew', async () => {
    render(<Place name="a" of={ids(20)} />, { wrapper: wrap });
    await pass(1_000);
    asked = [];
    act(() => client.clear());
    await pass(1_000);
    expect(asked).toEqual(ids(20));
    expect(seen.a!.every(Boolean)).toBe(true);
  });

  it('under StrictMode, too, nothing is asked twice and nothing stays behind', async () => {
    const { unmount } = render(<StrictMode><Place name="a" of={ids(20)} /></StrictMode>, { wrapper: wrap });
    await pass(1_000);
    expect(asked).toEqual(ids(20));
    unmount();
    await pass(0);
    expect(observers()).toBe(0);
  });
});

describe('a place that rests (Activity) and wakes without a new drawing', () => {
  const of = ids(20);
  const Resting = memo(function Resting() { return <Place name="a" of={of} enabled={false} />; });
  const page = (rests: boolean) => <Activity mode={rests ? 'hidden' : 'visible'}><Resting /></Activity>;
  const put = (id: string, v: string) => act(() => { client.setQueryData(['list', id], v); });

  it('shows an answer that was still held back when it went to rest', async () => {
    for (const id of of) client.setQueryData(['list', id], 'old');
    const { rerender } = render(page(false), { wrapper: wrap });
    await pass(1_000);
    put('c0', 'first');
    await pass(1);
    put('c1', 'new');
    rerender(page(true));
    await pass(1_000);
    rerender(page(false));
    await pass(1_000);
    expect(seen.a!.slice(0, 3)).toEqual(['first', 'new', 'old']);
  });

  it('follows its reads again when the cache let go of them meanwhile', async () => {
    for (const id of of) client.setQueryData(['list', id], 'old');
    const { rerender } = render(page(false), { wrapper: wrap });
    await pass(1_000);
    rerender(page(true));
    await pass(1_000);
    client.clear();
    rerender(page(false));
    await pass(1_000);
    put('c1', 'new');
    await pass(1_000);
    expect(seen.a![1]).toBe('new');
  });
});

it('one computer more: a read that fails is not asked again before its own pause is over', async () => {
  let fails = false;
  answer = (id) => (fails && id === 'c0' ? Promise.reject(new Error('silent')) : Promise.resolve('of ' + id));
  const two = (n: number) => <><Place name="a" of={ids(n)} /><Place name="b" of={ids(n)} /></>;
  const { rerender } = render(two(20), { wrapper: wrap });
  await pass(1_000);
  fails = true;
  await pass(50_000);
  asked = [];
  rerender(two(21));
  await pass(0);
  expect(asked).toEqual(['c20']);
});

describe('an answer that says what the last one said', () => {
  function Timed({ name, of, heeds }: { name: string; of: readonly string[]; heeds: (rows: Rows) => unknown }) {
    const rows = useOneSubscription(JSON.stringify([true, of]), () => of.map((id) => optionsOf(id, true)), heeds);
    drawn[name] = (drawn[name] ?? 0) + 1;
    seen[name] = rows.map((r) => r.dataUpdatedAt);
    return null;
  }

  it('draws nobody but the place that goes by the time of each answer; the rows are as of the new one', async () => {
    answer = (id) => Promise.resolve({ bots: [id] });
    const all = ids(100);
    render(<><Place name="plain" of={all} /><Timed name="timed" of={all} heeds={answerTimes} /></>, { wrapper: wrap });
    await pass(1_000);
    const before = { ...drawn }, first = seen.timed![0] as number;
    asked = [];
    await pass(60_000);
    expect(asked.length).toBeGreaterThanOrEqual(200);
    expect(drawn.plain).toBe(before.plain);
    expect(drawn.timed).toBeGreaterThan(before.timed!);
    expect(seen.timed![0]).toBeGreaterThan(first);
  });

  it('draws a place that takes only one thing from the times when that changes, and not before', async () => {
    const begun = Date.now();
    render(<Timed name="a" of={ids(3)} heeds={(rows) => rows.some((r) => r.dataUpdatedAt - begun > 50_000)} />, { wrapper: wrap });
    await pass(1_000);
    const before = drawn.a!;
    await pass(30_000);
    expect(drawn.a).toBe(before);
    await pass(30_000);
    expect(drawn.a).toBe(before + 1);
    await pass(60_000);
    expect(drawn.a).toBe(before + 1);
  });

  it('a new answer among 99 equal ones is drawn', async () => {
    let word = 'old';
    answer = (id) => Promise.resolve({ bots: [id === 'c7' ? word : id] });
    render(<Place name="a" of={ids(100)} />, { wrapper: wrap });
    await pass(1_000);
    const before = drawn.a!;
    word = 'new';
    await pass(31_000);
    expect(seen.a![7]).toEqual({ bots: ['new'] });
    expect(drawn.a).toBe(before + 1);
  });

  it('a new answer is drawn also when an equal one of another computer comes while it is held', async () => {
    let word = 'old';
    answer = (id) => new Promise((r) => { setTimeout(() => r({ bots: [id === 'c1' ? word : id] }), 10 * Number(id.slice(1))); });
    render(<Place name="a" of={ids(20)} />, { wrapper: wrap });
    await pass(1_000);
    word = 'new';
    await pass(31_000);
    expect(seen.a![1]).toEqual({ bots: ['new'] });
  });

  it('a failure after an answer is drawn, and the same failure again is not', async () => {
    let fails = false;
    answer = (id) => (fails ? Promise.reject(Object.assign(new Error('silent'), { traceId: String(Math.random()) })) : Promise.resolve('of ' + id));
    render(<Place name="a" of={ids(3)} />, { wrapper: wrap });
    await pass(1_000);
    const before = drawn.a!;
    fails = true;
    await pass(30_000);
    const failed = drawn.a!;
    expect(failed).toBeGreaterThan(before);
    asked = [];
    await pass(60_000);
    expect(asked.length).toBeGreaterThanOrEqual(3);
    expect(drawn.a).toBe(failed);
  });
});

describe('slowerAfter', () => {
  it('keeps the pace for a computer that is starting, then waits twice as long each time, five minutes at most', () => {
    expect([0, 1, 4, 5, 6, 7, 8, 99].map((n) => slowerAfter(30_000, n))).toEqual([30_000, 30_000, 30_000, 60_000, 120_000, 240_000, FAILING_POLL_MS, FAILING_POLL_MS]);
    expect(slowerAfter(600_000, 9)).toBe(600_000);
  });
});
