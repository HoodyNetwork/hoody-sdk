// Vitest: a stale computer list is read again while All computers is on screen (AllReads useListReread), so an old
// answer does not leave "Some chats may not be shown" under a whole list. Real core (the containers read goes stale 30 s
// after its answer), controlled time. A hidden tab or a kept page behind another sends nothing and reads once when it
// shows again; never two reads at once, never two within LIST_REREAD_MS; nothing after a failed read or an unmount.
import { bootFixtureCore, containersRoute, CoreQueryProvider, queryClient, reply, useComputersAll, type FixtureAnswer } from '@core';
import type * as Kit from '@kit';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIST_REREAD_MS, useListReread } from './AllReads';

const page = vi.hoisted(() => ({ shown: true }));
vi.mock('@kit', async (original) => ({ ...(await original<typeof Kit>()), usePageShown: () => page.shown }));

/** Core's staleTime of the containers list (core/power.ts). */
const STALE_MS = 30_000;
const ROW = { id: 'a'.repeat(24), name: 'atlas', status: 'running' };
let asked = 0;
let answer: () => FixtureAnswer;
const whole = (): FixtureAnswer => ({ body: { data: { computers: [ROW], pagination: { total: 1, page: 1, limit: 100, totalPages: 1 } } } });

const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
function tab(state: 'visible' | 'hidden') {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
}
/** Another change marks the list old without reading it. */
const markOld = () => act(async () => {
  await queryClient.invalidateQueries({ predicate: (q) => q.queryKey.includes(containersRoute.id), refetchType: 'none' });
});
async function mount() {
  const h = renderHook(() => { const list = useComputersAll(); useListReread(); return list; }, { wrapper: CoreQueryProvider });
  await pass(100);
  expect(h.result.current.complete).toBe(true);
  expect(asked).toBe(1);
  return h;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  page.shown = true;
  asked = 0;
  answer = whole;
  bootFixtureCore({ rules: [reply(containersRoute, () => { asked++; return answer(); })] });
  queryClient.clear();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('the computer list goes stale while All computers is on screen', () => {
  it('is read again once it is stale, not before, and again after the next 30 s', async () => {
    await mount();
    await pass(STALE_MS - 500);
    expect(asked).toBe(1);
    await pass(1000);
    expect(asked).toBe(2);
    await pass(STALE_MS - 1500);
    expect(asked).toBe(2);
    await pass(2000);
    expect(asked).toBe(3);
  });

  it('marked old again and again: at most one read per LIST_REREAD_MS', async () => {
    await mount();
    await markOld();
    await pass(10);
    expect(asked).toBe(2);
    await markOld();
    await pass(LIST_REREAD_MS - 100);
    expect(asked).toBe(2);
    await pass(200);
    expect(asked).toBe(3);
  });

  it('never a second read while one is in flight', async () => {
    await mount();
    answer = () => ({ ...whole(), delayMs: 60_000 });
    await pass(STALE_MS + 500);
    expect(asked).toBe(2);
    await markOld();
    await pass(LIST_REREAD_MS * 2);
    expect(asked).toBe(2);
  });

  it('a failed re-read is not repeated by itself; a later good answer starts it again', async () => {
    const h = await mount();
    answer = () => ({ status: 500, body: { error: 'INTERNAL' } });
    await pass(STALE_MS + 500);
    expect(asked).toBe(2);
    expect(h.result.current.failed).toBe(true);
    await pass(STALE_MS * 3);
    expect(asked).toBe(2);
    answer = whole;
    act(() => { h.result.current.retry(); });
    await pass(100);
    expect(asked).toBe(3);
    await pass(STALE_MS + 500);
    expect(asked).toBe(4);
  });

  it('a hidden tab sends nothing; shown again, it reads once at once', async () => {
    await mount();
    tab('hidden');
    await pass(STALE_MS * 4);
    expect(asked).toBe(1);
    tab('visible');
    await pass(100);
    expect(asked).toBe(2);
    await pass(STALE_MS - 1000);
    expect(asked).toBe(2);
  });

  it('hidden while a re-read waits its turn: it is not sent; shown again, it is', async () => {
    await mount();
    await markOld();
    await pass(10);
    expect(asked).toBe(2);
    await markOld();
    tab('hidden');
    await pass(LIST_REREAD_MS * 2);
    expect(asked).toBe(2);
    tab('visible');
    await pass(100);
    expect(asked).toBe(3);
  });

  it('a page kept loaded behind another sends nothing; shown again, it reads once at once', async () => {
    const h = await mount();
    page.shown = false;
    h.rerender();
    await pass(STALE_MS * 4);
    expect(asked).toBe(1);
    page.shown = true;
    h.rerender();
    await pass(100);
    expect(asked).toBe(2);
  });

  it('unmounted, a waiting re-read is dropped', async () => {
    const h = await mount();
    await markOld();
    await pass(10);
    await markOld();
    expect(asked).toBe(2);
    h.unmount();
    await pass(STALE_MS * 4);
    expect(asked).toBe(2);
  });
});
