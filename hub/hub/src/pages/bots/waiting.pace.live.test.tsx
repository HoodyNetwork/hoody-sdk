// Vitest on a live page: a decision made ELSEWHERE (another tab, another device) reaches this Hub's "waiting for you"
// sooner. Core's Bot reads poll at WAITING_POLL_MS while their answer shows a Bot waiting for a person, at their own pace
// otherwise (source.ts paceWhile, pollAfter); and the Bot pane's stream, when it says the Bot changed (a `state` frame),
// reads that Bot's computer's approval reads again at once while they show it waiting (core refreshWaitingBot), and no
// other computer's; nothing while none shows it waiting, and a list load already out is joined, never sent again.
import { CoreQueryProvider, queryClient, useComputerBots } from '@core';
import type * as CoreModule from '@core';
import { boot, calls, onFetch, settle } from '@core/test/env';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTargets, useLog } from './data';

type Opened = { input: { onEvent(n: string, d: string, id?: string): void; onState?(s: unknown): void } };
const opened: Opened[] = [];
vi.mock('@core', async (importOriginal) => {
  const actual = await importOriginal<typeof CoreModule>();
  return {
    ...actual,
    budgetedStream: (_route: unknown, input: Opened['input']) => {
      opened.push({ input });
      return { close: vi.fn(), setRank: () => {} };
    },
  };
});

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const KEY = `c1~${R1}~gk`;
const T1 = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } };
const T2 = { project: { id: 'p1' }, container: { id: 'c2', server_name: 'sv2' } };
const flush = async () => { for (let i = 0; i < 20; i++) await settle(); };
const world = { waiting: true };
const gk = () => ({ id: 'gk', realm: R1, name: 'Gatekeeper', pending_gate: world.waiting ? { session_id: 's', gate_id: 'g1', generation: 3, type: 'confirm', summary: 'deploy' } : null });
function serve() {
  onFetch((c) => {
    const u = new URL(c.url);
    if (u.pathname.endsWith('/bots/gk/log')) return { status: 200, body: { items: [{ seq: 1, at: '2026-12-21T10:00:00Z', role: 'bot', text: 'r' }], meta: { has_more: false } } };
    if (u.pathname.endsWith('/bots/gk')) return { status: 200, body: gk() };
    if (u.pathname.endsWith('/bots')) return { status: 200, body: { items: c.url.includes('sv1') ? [gk()] : [], meta: { total: 1 }, suspended_count: 0 } };
    return { status: 404, body: { error: { code: 'not_found', message: 'x' } } };
  });
}
const listReads = (host: string) => calls.filter((c) => c.method === 'GET' && new URL(c.url).pathname.endsWith('/bots') && c.url.includes(host)).length;

beforeEach(() => {
  opened.length = 0;
  boot({ realm: R1 });
  queryClient.clear();
  Object.assign(world, { waiting: true });
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }, { id: 'c2', project_id: 'p1', server_name: 'sv2' }]);
  serve();
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('a decision made elsewhere reaches "waiting for you" sooner', () => {
  it('a computer whose list shows a Bot waiting is read every 10 s; once nothing waits, at its own pace (15 s) again', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    renderHook(() => useComputerBots(T1), { wrapper: CoreQueryProvider });
    await act(flush);
    const tick = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); await flush(); });
    let before = listReads('sv1');
    await tick(10_000);
    expect(listReads('sv1')).toBe(before + 1);
    // Decided elsewhere: the next answer shows nothing waiting.
    world.waiting = false;
    await tick(10_000);
    before = listReads('sv1');
    await tick(10_000);
    expect(listReads('sv1')).toBe(before);
    await tick(5_000);
    expect(listReads('sv1')).toBe(before + 1);
  });

  it('a computer with nothing waiting keeps its own pace: no read at 10 s', async () => {
    world.waiting = false;
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    renderHook(() => useComputerBots(T1), { wrapper: CoreQueryProvider });
    await act(flush);
    const before = listReads('sv1');
    await act(async () => { vi.advanceTimersByTime(10_000); await flush(); });
    expect(listReads('sv1')).toBe(before);
  });

  it('a computer whose last list read failed goes back to its own pace, whatever waiting answer it kept', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    renderHook(() => useComputerBots(T1), { wrapper: CoreQueryProvider });
    await act(flush);
    const tick = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); await flush(); });
    onFetch((c) => (new URL(c.url).pathname.endsWith('/bots') ? { status: 500, body: { error: { code: 'server_error', message: 'x' } } } : { status: 404, body: { error: { code: 'not_found', message: 'x' } } }));
    // The 10 s read fails (its waiting answer is kept): from then on 15 s, not 10 s.
    await tick(10_000);
    const failed = listReads('sv1');
    await tick(10_000);
    expect(listReads('sv1')).toBe(failed);
    await tick(5_000);
    expect(listReads('sv1')).toBe(failed + 1);
  });

  // The stream's wake is polite (core refreshWaitingBot): coalesced within 2 s of a read's last answer, and never during the
  // server's Retry-After. `later` moves the clock past that window.
  const later = (ms: number) => { const t = Date.now() + ms; vi.spyOn(Date, 'now').mockReturnValue(t); };
  const frame = () => act(async () => { opened[0]!.input.onEvent('state', '{}', undefined); await flush(); });

  it('the Bot pane\'s stream saying the Bot changed reads its computer\'s Bot list at once, and not another computer\'s', async () => {
    renderHook(() => ({ log: useLog(KEY, { stream: true }), one: useComputerBots(T1), two: useComputerBots(T2) }), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(opened).toHaveLength(1);
    const one = listReads('sv1'), two = listReads('sv2');
    later(3_000);
    await frame();
    expect(listReads('sv1')).toBe(one + 1);
    expect(listReads('sv2')).toBe(two);
  });

  it('a frame for a Bot no read shows waiting reads nothing (no extra request while nothing waits)', async () => {
    world.waiting = false;
    renderHook(() => ({ log: useLog(KEY, { stream: true }), one: useComputerBots(T1) }), { wrapper: CoreQueryProvider });
    await act(flush);
    const one = listReads('sv1');
    later(3_000);
    await frame();
    await frame();
    expect(listReads('sv1')).toBe(one);
  });

  it('a frame while the list load is out joins it: never cancelled, never a second request', async () => {
    renderHook(() => ({ log: useLog(KEY, { stream: true }), one: useComputerBots(T1) }), { wrapper: CoreQueryProvider });
    await act(flush);
    later(3_000);
    // The list's next answer is held until released.
    let release: () => void = () => undefined;
    onFetch((c) => {
      const u = new URL(c.url);
      if (u.pathname.endsWith('/bots')) return new Promise((done) => { release = () => done({ status: 200, body: { items: [gk()], meta: { total: 1 }, suspended_count: 0 } }); });
      if (u.pathname.endsWith('/bots/gk')) return { status: 200, body: gk() };
      return { status: 200, body: { items: [], meta: { has_more: false } } };
    });
    const before = listReads('sv1');
    await frame();
    expect(listReads('sv1')).toBe(before + 1);
    later(6_000);
    await frame();
    expect(listReads('sv1')).toBe(before + 1);
    await act(async () => { release(); await flush(); });
    expect(listReads('sv1')).toBe(before + 1);
  });

  it('a burst of frames (a reconnect right after a read) costs one read', async () => {
    renderHook(() => ({ log: useLog(KEY, { stream: true }), one: useComputerBots(T1) }), { wrapper: CoreQueryProvider });
    await act(flush);
    const one = listReads('sv1');
    // Right after the list answered: nothing.
    await frame();
    expect(listReads('sv1')).toBe(one);
    later(3_000);
    await frame();
    await frame();
    await frame();
    expect(listReads('sv1')).toBe(one + 1);
  });

  it('a frame while the server asked to wait (429, Retry-After) reads nothing', async () => {
    renderHook(() => ({ log: useLog(KEY, { stream: true }), one: useComputerBots(T1) }), { wrapper: CoreQueryProvider });
    await act(flush);
    onFetch((c) => {
      const u = new URL(c.url);
      if (u.pathname.endsWith('/bots')) return { status: 429, body: { error: { code: 'rate_limited', message: 'x' } }, headers: { 'Retry-After': '120' } };
      if (u.pathname.endsWith('/bots/gk')) return { status: 200, body: gk() };
      return { status: 200, body: { items: [], meta: { has_more: false } } };
    });
    later(3_000);
    await frame();
    const refused = listReads('sv1');
    later(5_000);
    await frame();
    expect(listReads('sv1')).toBe(refused);
  });
});
