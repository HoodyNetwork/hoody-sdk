// Which chats wait for the person, for the runs lists: the chat list's own read, made only while a run is going; a run whose chat waits
// is told apart, and a read that failed says nothing.
import { act, renderHook } from '@testing-library/react';
import { CoreQueryProvider, queryClient } from '@core';
import { setTarget } from '@core/ctx';
import { boot, calls, onFetch, settle, R1, TARGET } from '@core/test/env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { needsYou, useWaitingChats } from './waiting';

const path = (u: string) => new URL(u).pathname;
const gateCalls = () => calls.filter((c) => path(c.url).endsWith('/agent/gates'));
let answer: { status: number; body: unknown };
const flush = async () => {
  for (let i = 0; i < 10; i++) await act(async () => { await settle(); });
};

beforeEach(() => {
  boot({ realm: 'all' });
  setTarget(TARGET);
  queryClient.clear();
  calls.length = 0;
  answer = { status: 200, body: { items: [{ session_id: 's-1', realm: 'global' }, { session_id: 's-2', realm: R1 }], meta: { total: 2 } } };
  onFetch((c) => (path(c.url).endsWith('/agent/gates') ? answer : { status: 404, body: { error: 'no', code: 'not_found' } }));
});
afterEach(() => { queryClient.clear(); });

describe('the chats that wait', () => {
  it('are read while a run is going, each in its own realm', async () => {
    const h = renderHook(() => useWaitingChats(true), { wrapper: CoreQueryProvider });
    await flush();
    expect(gateCalls().length).toBeGreaterThan(0);
    expect(needsYou({ state: 'running', realm: 'global', sid: 's-1' }, h.result.current)).toBe(true);
    expect(needsYou({ state: 'running', realm: R1, sid: 's-2' }, h.result.current)).toBe(true);
    expect(needsYou({ state: 'running', realm: 'global', sid: 's-2' }, h.result.current)).toBe(false);
    h.unmount();
  });
  it('are not read when no run is going', async () => {
    const h = renderHook(() => useWaitingChats(false), { wrapper: CoreQueryProvider });
    await flush();
    expect(gateCalls()).toHaveLength(0);
    expect(h.result.current.size).toBe(0);
    h.unmount();
  });
  it('a read that failed says nothing', async () => {
    answer = { status: 500, body: { error: 'no', code: 'internal' } };
    const h = renderHook(() => useWaitingChats(true), { wrapper: CoreQueryProvider });
    await flush();
    expect(h.result.current.size).toBe(0);
    h.unmount();
  });
});
