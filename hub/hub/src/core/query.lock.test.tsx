// query.lock.test.tsx: a lock drops what no page on the screen reads, also an answer that lands while it is locked; what the page
// behind the lock shows stays, and so does everything when nothing is locked.
// drawn: whether a page still reads an answer is only known from a mounted hook.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { LOCK_PREFIX, lockTab } from './applock';
import { defineQuery, forgetUnseen, queryClient } from './query';
import { defineRoute } from './routes';
import { boot, deferred, onFetch, R1, settle, UID } from './test/env';

const read = (path: string) => defineQuery(defineRoute<{ data?: string }>({ method: 'GET', path, scope: 'base' }), { select: (r) => r?.data ?? null });
const left = read('/auth/tokens'), shown = read('/users/auth/me');
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
const kept = () => queryClient.getQueryCache().getAll().map((q) => q.state.data);
const start = () => { boot({ realm: R1 }); queryClient.clear(); };

it('drops what an earlier page read and keeps what the page behind the lock shows', async () => {
  start();
  onFetch((c) => ({ status: 200, body: { data: c.url.includes('tokens') ? 'left' : 'shown' } }));
  const before = renderHook(() => left.use(undefined), { wrapper });
  const page = renderHook(() => shown.use(undefined), { wrapper });
  await act(async () => { await settle(); });
  before.unmount();
  expect(kept()).toHaveLength(2);
  forgetUnseen(() => true);
  expect(kept()).toEqual([{ data: 'shown' }]);
  expect(page.result.current.data).toBe('shown');
});

it.each([[true, 0], [false, 1]])('an answer that lands with the tab locked: %s', async (locked, left_) => {
  start();
  const gate = deferred();
  onFetch(async () => { await gate.p; return { status: 200, body: { data: 'late' } }; });
  const answer = left.fetch(undefined).catch(() => null);
  await settle();
  forgetUnseen(() => locked);
  gate.res();
  await answer;
  await settle();
  expect(kept()).toHaveLength(left_);
});

it('locking the tab does it by itself', async () => {
  start();
  onFetch((c) => ({ status: 200, body: { data: c.url.includes('tokens') ? 'left' : 'shown' } }));
  const before = renderHook(() => left.use(undefined), { wrapper });
  renderHook(() => shown.use(undefined), { wrapper });
  await act(async () => { await settle(); });
  before.unmount();
  // Any record, a readable one or not, means this account has a passcode here.
  localStorage.setItem(LOCK_PREFIX + UID, 'x');
  try {
    act(() => { expect(lockTab()).toBe(true); });
    expect(kept()).toEqual([{ data: 'shown' }]);
  } finally {
    localStorage.removeItem(LOCK_PREFIX + UID);
  }
});
