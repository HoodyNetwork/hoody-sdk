// A computer that starts after the others have answered is asked first: it counts as "being read" for its own ten seconds, and only then,
// or when its read failed, as one that did not answer.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PATIENCE, useRealmChats, type Host } from './waitingChats';

interface Read { data?: unknown; isError: boolean; dataUpdatedAt?: number }
const net = vi.hoisted(() => ({ of: (_id: string): { data?: unknown; isError: boolean } => ({ isError: false }) }));
vi.mock('@core', async (load) => ({
  ...(await load<object>()),
  useCore: () => ({ account: 'a', realm: 'all', gen: 1, loggingOut: false, target: null }),
  useAgentBackoffRev: () => 0, agentHeld: () => false, onPinned: () => () => {}, pinnedRev: () => 0, pinnedAt: () => false, markPinned: () => {},
  chatPlace: (t: { container: { id: string } }) => t.container.id, chatListRealm: () => ({ here: false, realm: 'all' }),
  useRealms: () => ({ rows: [] }),
  coreSource: () => ({
    useQueries: (_key: string, asks: readonly (string | { target: { container: { id: string } } })[]) => asks.map((a): Read => net.of(typeof a === 'string' ? a : a.target.container.id)),
  }),
}));

const NONE = new Set<string>();
const hosts = (...ids: string[]): Host[] => ids.map((id) => ({ id, project: 'p', name: id, node: 's1' }));
const answer = { isError: false, dataUpdatedAt: 1, data: { sessions: [], gates: [], items: [], bots: [], omitted: 0, total: 0 } };
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const start = () => {
  net.of = (id) => (id === 'a' ? answer : { isError: false });
  const view = renderHook(({ list }) => useRealmChats(list, [], [], NONE), { initialProps: { list: hosts('a') } });
  expect(view.result.current).toMatchObject({ chats: { known: true }, unheard: { asking: false, unread: [] } });
  act(() => { vi.advanceTimersByTime(PATIENCE * 3); });
  view.rerender({ list: hosts('a', 'b') });
  return view;
};

it('is being read at first, and did not answer once its own wait is over', () => {
  const { result } = start();
  expect(result.current.unheard).toMatchObject({ asking: true, unread: [] });
  act(() => { vi.advanceTimersByTime(PATIENCE - 100); });
  expect(result.current.unheard).toMatchObject({ asking: true, unread: [] });
  act(() => { vi.advanceTimersByTime(200); });
  expect(result.current.unheard).toMatchObject({ asking: false, unread: ['b'] });
});

it('one that did not answer keeps its name while it is asked again, until it answers; after a new start it is waited for afresh', () => {
  const view = start();
  const again = (b: object, ...ids: string[]) => { net.of = (id) => (id === 'a' ? answer : b as { isError: boolean }); view.rerender({ list: hosts(...ids) }); return view.result.current; };
  const failed = again({ isError: true }, 'a', 'b');
  expect(failed.unheard).toMatchObject({ asking: false, unread: ['b'] });
  const retried = again({ isError: false }, 'a', 'b');
  expect(retried.unheard).toBe(failed.unheard);
  expect(retried.chats).toBe(failed.chats);
  expect(again(answer, 'a', 'b').unheard).toMatchObject({ asking: false, unread: [] });
  again({ isError: true }, 'a', 'b');
  again({ isError: false }, 'a');
  expect(again({ isError: false }, 'a', 'b').unheard).toMatchObject({ asking: true, unread: [] });
});

it('a read that failed is named at once', () => {
  const view = start();
  net.of = (id) => (id === 'a' ? answer : { isError: true });
  view.rerender({ list: hosts('a', 'b') });
  expect(view.result.current.unheard).toMatchObject({ asking: false, unread: ['b'] });
});
