// RefreshFresh(match, { own: true }) never joins a read-back already out. A save's
// pre-write read must be a request sent after the press: joining an earlier flight would hand it an answer captured
// before the press. The earlier caller is cancelled (null, never the older answer as fresh); later read-backs join the
// own flight. Without a connection it has no answer at once, so nothing that waits for it goes out by itself later.
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defineQuery, queryClient, readBeforeSend, refreshFresh } from './query';
import { defineRoute } from './routes';
import { boot, calls, onFetch, R1, settle } from './test/env';

describe('refreshFresh own: never joins an earlier flight', () => {
  beforeEach(() => { boot({ realm: R1 }); queryClient.clear(); });
  afterEach(() => { onlineManager.setOnline(true); cleanup(); });

  async function mount(path: string) {
    const list = defineRoute<{ data: string[] }>({ method: 'GET', path, scope: 'agent' });
    const rows = defineQuery(list, { select: (r) => r.data });
    let n = 0;
    const held: (() => void)[] = [];
    // Request 2 answers only when released, with what the server held when it was sent; later ones answer at once.
    onFetch(() => {
      n++;
      const v = 'v' + n;
      if (n !== 2) return { status: 200, body: { data: [v] } };
      return new Promise((res) => { held.push(() => res({ status: 200, body: { data: [v] } })); });
    });
    const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    function Probe() { rows.use(undefined); return null; }
    render(<Probe />, { wrapper: wrap });
    await act(async () => { await settle(); });
    const reqs = () => calls.filter((c) => c.url.includes(path)).length;
    return { match: (k: readonly unknown[]): boolean => k.includes(list.id), rows, held, reqs };
  }

  it('without own a second read-back joins the one out (one request); with own it sends its own and answers with it', async () => {
    const { match, held, reqs } = await mount('/ai12e/own');
    expect(reqs()).toBe(1);
    const early = refreshFresh(match);
    await act(async () => { await settle(); });
    expect(reqs()).toBe(2);
    // A plain read-back joins: no new request.
    const joined = refreshFresh(match);
    await act(async () => { await settle(); });
    expect(reqs()).toBe(2);
    // own: a new request, sent after this call began; its answer is v3, never the held v2.
    const own = await refreshFresh(match, { own: true });
    expect(reqs()).toBe(3);
    expect(own.state).toBe('fresh');
    expect(own.answers.map((a) => a.data)).toEqual([{ data: ['v3'] }]);
    held.forEach((r) => r());
    await act(async () => { await settle(); });
    // The earlier callers never get the older answer as fresh.
    for (const f of [await early, await joined]) {
      if (f.state === 'fresh') expect(f.answers.map((a) => a.data)).not.toEqual([{ data: ['v2'] }]);
    }
  });

  it('a read-back after the own one joins it, not the cancelled earlier flight', async () => {
    const { match, reqs } = await mount('/ai12e/after');
    void refreshFresh(match);
    await act(async () => { await settle(); });
    const own = refreshFresh(match, { own: true });
    const after = refreshFresh(match);
    const [o, a] = await Promise.all([own, after]);
    expect(reqs()).toBe(3);
    expect(o.answers.map((x) => x.data)).toEqual([{ data: ['v3'] }]);
    expect(a.state === 'fresh' ? a.answers.map((x) => x.data) : null).toEqual([{ data: ['v3'] }]);
  });

  it('without a connection an own read ends at once with no answer; a later one sends its own; a plain read-back waits', async () => {
    const { match, rows } = await mount('/ai12e/offline');
    const within = <T,>(p: Promise<T>) => Promise.race([p, new Promise<'waits'>((r) => { setTimeout(() => r('waits'), 200); })]);
    act(() => onlineManager.setOnline(false));
    expect(await within(refreshFresh(match, { own: true }))).toEqual({ state: 'failed', answers: [] });
    expect(await within(rows.readFresh(undefined, { own: true }))).toBeNull();
    const plain = rows.readFresh(undefined);
    expect(await within(plain)).toBe('waits');
    act(() => onlineManager.setOnline(true));
    // The next press: its own request, answered.
    expect(await within(rows.readFresh(undefined, { own: true }))).not.toBeNull();
    await act(async () => { await settle(); });
  });

  it('a read-back that waited for the connection is answered when it is back', async () => {
    const { rows, held } = await mount('/ai12e/plain-offline');
    act(() => onlineManager.setOnline(false));
    const plain = rows.readFresh(undefined);
    await act(async () => { await settle(); });
    act(() => onlineManager.setOnline(true));
    // Request 2 is the one mount() holds.
    await act(async () => { await settle(); });
    held.forEach((r) => r());
    expect(await plain).toEqual({ data: ['v2'] });
  });
});

describe('readBeforeSend: a page\'s own list read again right before a change', () => {
  beforeEach(() => { boot({ realm: R1 }); queryClient.clear(); });
  afterEach(() => { onlineManager.setOnline(true); cleanup(); });

  // The list on show is ['v1']; every later request is held until the test answers it.
  async function page(path: string) {
    const rows = defineQuery(defineRoute<{ data: string[] }>({ method: 'GET', path, scope: 'agent' }), { select: (r) => r.data });
    const asked: ((status: number) => void)[] = [];
    let n = 0;
    onFetch(() => {
      const v = `v${++n}`;
      if (n === 1) return { status: 200, body: { data: [v] } };
      return new Promise((res) => { asked.push((status) => res({ status, body: status === 200 ? { data: [v] } : { error: 'no' } })); });
    });
    let refetch!: ReturnType<typeof rows.use>['refetch'];
    function List() { refetch = rows.use(undefined).refetch; return null; }
    const view = render(<QueryClientProvider client={queryClient}><List /></QueryClientProvider>);
    await act(async () => { await settle(); });
    const reqs = () => calls.filter((c) => c.url.includes(path)).length;
    const answer = async (status = 200) => { await act(async () => { asked.splice(0).forEach((a) => a(status)); await settle(); }); };
    return { press: (still?: () => boolean) => readBeforeSend(refetch, still), answer, reqs, leave: () => view.unmount() };
  }

  it('answers with what a request of this press fetched', async () => {
    const { press, answer, reqs } = await page('/before-send/read');
    const got = press();
    await answer();
    expect(await got).toEqual({ data: ['v2'] });
    expect(reqs()).toBe(2);
  });

  it('without a connection it is null at once, and nothing goes out when the connection is back', async () => {
    const { press, reqs } = await page('/before-send/offline');
    act(() => onlineManager.setOnline(false));
    expect(await press()).toBeNull();
    await act(async () => { onlineManager.setOnline(true); await settle(); });
    expect(reqs()).toBe(1);
  });

  it('a refused read is null, with the older list still on show', async () => {
    const { press, answer } = await page('/before-send/refused');
    const got = press();
    await answer(500);
    expect(await got).toBeNull();
  });

  it('a page left while it is read is null: the list from before is not taken for the answer', async () => {
    const { press, answer, leave } = await page('/before-send/left');
    await new Promise((r) => { setTimeout(r, 5); });
    const got = press();
    leave();
    await answer();
    expect(await got).toBeNull();
  });

  it('null too when the page says it no longer stands', async () => {
    const { press, answer } = await page('/before-send/still');
    const got = press(() => false);
    await answer();
    expect(await got).toBeNull();
  });
});
