import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CoreQueryProvider, queryClient, refreshServerNames } from '@core';
import { boot, onFetch, UID } from '@core/test/env';
import { useAllowance } from './data';

const mount = () => renderHook(useAllowance, { wrapper: CoreQueryProvider });
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
let calls: number;
let display: string | undefined;
let delayMs: number;

beforeEach(() => {
  vi.useFakeTimers();
  boot();
  queryClient.clear();
  calls = 0;
  delayMs = 0;
  display = undefined;
  onFetch((c) => {
    if (!c.url.endsWith('/free-ai-usage')) return { status: 200, body: { data: [] } };
    calls++;
    const server = { id: '6612aa0b0c0d0e0f10111218', name: 'paid-6612aa0b0c0d0e0f10111218', display_name: display };
    return { status: 200, delayMs, body: { data: { servers: [{ server, status: 'unavailable' }] } } };
  });
});

afterEach(() => {
  queryClient.clear();
  vi.useRealTimers();
});

it('combines name changes in the freshness window into one mounted allowance refresh', async () => {
  const view = mount();
  await advance(100);
  expect(view.result.current.data?.servers[0]?.name).toBe('Server');
  display = 'Bright Lynx';
  await act(() => refreshServerNames(UID));
  await advance(100);
  display = 'Denver Lab';
  await act(() => refreshServerNames(UID));
  await advance(14_700);
  expect(calls).toBe(1);
  await advance(200);
  await advance(10);
  expect(view.result.current.data?.servers[0]).toMatchObject({ name: 'Denver Lab', ok: false });
  await advance(60_000);
  expect(calls).toBe(2);
  view.unmount();
});

it('does not mistake a pre-rename request finishing late for a fresh name', async () => {
  delayMs = 500;
  display = 'Bright Lynx';
  const view = mount();
  await advance(100);
  display = 'Denver Lab';
  await act(() => refreshServerNames(UID));
  await advance(500);
  expect(view.result.current.data?.servers[0]?.name).toBe('Bright Lynx');
  await advance(14_800);
  expect(calls).toBe(1);
  await advance(800);
  expect(view.result.current.data?.servers[0]?.name).toBe('Denver Lab');
  expect(calls).toBe(2);
  view.unmount();
});

it('cancels the scheduled read on leaving and resumes the wait on a quick return', async () => {
  const view = mount();
  await advance(100);
  display = 'Bright Lynx';
  await act(() => refreshServerNames(UID));
  view.unmount();
  await advance(5_000);
  const reopened = mount();
  await advance(9_800);
  expect(calls).toBe(1);
  await advance(200);
  expect(reopened.result.current.data?.servers[0]?.name).toBe('Bright Lynx');
  expect(calls).toBe(2);
  reopened.unmount();
});

it('leaves an unmounted allowance alone and lets its normal read on return settle the rename', async () => {
  const view = mount();
  await advance(100);
  view.unmount();
  display = 'Calm Falcon';
  await act(() => refreshServerNames(UID));
  await advance(30_000);
  expect(calls).toBe(1);
  const reopened = mount();
  await advance(100);
  expect(reopened.result.current.data?.servers[0]?.name).toBe('Calm Falcon');
  await advance(60_000);
  expect(calls).toBe(2);
  reopened.unmount();
});
