import { QueryObserver } from '@tanstack/query-core';
import { beforeEach, expect, it, vi } from 'vitest';
import { hostEnv } from './host-env';
import { boot, UID } from './test/env';
import { queryClient } from './query';
import { observeServerUpdates, refreshServerNames, serverNameChanged, watchServerNames } from './server-refresh';

beforeEach(() => { boot(); queryClient.clear(); });

it('invalidates both Servers sources, placement, shell, widgets and billing across the owner’s realms only', async () => {
  const reads = [
    ['src', 'computers', 'serverFact'], ['src', 'computers', 'serverFacts'], ['src', 'computers', 'servers'],
    ['src', 'computers', 'placeFacts'], ['src', 'computers', 'subscriptions'], ['src', 'billing', 'subs'],
    ['src', 'billing', 'kinds'], ['src', 'billing', 'extendRentals'], ['src', 'computers', 'snapRows'],
    ['src', 'bots', 'computers'], ['src', 'realms', 'computers'], ['src', 'scripts', 'containers'], ['GET realm /computers'], ['GET realm /computers/:id'],
  ];
  const keys = ['one', 'two'].flatMap((realm) => reads.map((read) => ['hub', UID, realm, 1, ...read]));
  const other = ['hub', 'other', 'one', 1, 'GET realm /computers'];
  const untouched = [
    ['src', 'billing', 'usage'], ['src', 'ai', 'allowance'], ['src', 'computers', 'aiUsage'],
    ['src', 'computers', 'serverCommands'], ['src', 'computers', 'usage'], ['src', 'apps', 'computer'],
    ['GET base /users/me/free-ai-usage'], ['GET base /servers/:id/available-commands'], ['GET base /rentals/:id/runtime'],
  ].map((read) => ['hub', UID, 'one', 1, ...read]);
  const runtime = ['hub', UID, 'one', 1, 'GET realm /computers/:id', { id: 'one' }, { runtime: true }, null, null];
  for (const key of [...keys, other, runtime, ...untouched]) queryClient.setQueryData(key, 1);
  const stale = (key: unknown[]) => queryClient.getQueryState(key)?.isInvalidated;
  await refreshServerNames('other');
  expect(keys.some(stale)).toBe(false);
  await refreshServerNames(UID);
  expect(keys.filter((key) => !stale(key))).toEqual([]);
  expect(stale(other)).toBe(false);
  expect(stale(runtime)).toBe(false);
  expect(untouched.filter(stale)).toEqual([]);
});

it('leaves mounted reads alone on focus and refreshes labels once even when the sending tab receives its post', async () => {
  const listeners = new Set<(message: unknown) => void>();
  const post = vi.fn((message: unknown) => listeners.forEach((listener) => listener(message)));
  const channel = vi.spyOn(hostEnv(), 'channel').mockImplementation(() => ({
    post, close() {}, onMessage(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  }));
  const labels = vi.fn(async () => 2);
  const usage = vi.fn(async () => 2);
  const mount = (key: string[], queryFn: typeof labels) => new QueryObserver(queryClient, {
    queryKey: ['hub', UID, 'all', 1, ...key], initialData: 1, staleTime: Infinity, queryFn,
  }).subscribe(() => {});
  const off = [
    mount(['src', 'billing', 'subs'], labels), mount(['src', 'billing', 'usage'], usage),
    mount(['src', 'computers', 'aiUsage'], usage), mount(['src', 'ai', 'allowance'], usage),
    mount(['GET base /users/me/free-ai-usage'], usage),
  ];
  const stop = watchServerNames(UID);
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  try {
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    await tick();
    expect(labels).not.toHaveBeenCalled();
    expect(usage).not.toHaveBeenCalled();
    serverNameChanged(UID);
    await tick();
    expect(post).toHaveBeenCalledTimes(1);
    expect(labels).toHaveBeenCalledTimes(1);
    post({ type: 'server.updated', account: UID, sender: 'another-tab' });
    await tick();
    expect(labels).toHaveBeenCalledTimes(2);
    observeServerUpdates(UID, { data: { events: [{ id: 'new', event_type: 'server.updated' }] } });
    await tick();
    expect(labels).toHaveBeenCalledTimes(3);
    expect(usage).not.toHaveBeenCalled();
  } finally {
    stop?.();
    off.forEach((unsubscribe) => unsubscribe());
    channel.mockRestore();
  }
});

it('an owner update invalidates once and rejects events from a different session', async () => {
  const k = ['hub', UID, 'all', 1, 'GET realm /servers'];
  const event = { data: { events: [{ id: 'evt', event_type: 'server.updated' }] } };
  queryClient.setQueryData(k, 'old');
  observeServerUpdates('other', event);
  expect(queryClient.getQueryState(k)?.isInvalidated).toBe(false);
  observeServerUpdates(UID, event);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(queryClient.getQueryState(k)?.isInvalidated).toBe(true);
  queryClient.setQueryData(k, 'fresh');
  observeServerUpdates(UID, event);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(queryClient.getQueryState(k)?.isInvalidated).toBe(false);
});
