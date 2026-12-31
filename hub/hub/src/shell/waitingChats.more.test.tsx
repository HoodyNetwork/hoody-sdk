// The shell reads the chats of READ_MAX computers by itself. The search can ask for the others: once, some at a time, and again for one that failed.
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NOW_MS, READ_MAX, useMoreChats, type Host } from './waitingChats';

interface Read { data?: unknown; dataUpdatedAt?: number; isError: boolean; isFetching: boolean; error?: { code: string }; refetch: () => void }
const net = vi.hoisted(() => ({ reads: new Map<string, Read>(), sent: [] as string[], pinned: new Set<string>(), draw: () => {} }));
vi.mock('@core', async (load) => ({
  ...(await load<object>()),
  useCore: () => ({ account: 'a', realm: 'all', gen: 1, loggingOut: false, target: { project: { id: 'p' }, container: { id: 'c9' } } }),
  useAgentBackoffRev: () => 0, agentHeld: () => false, onPinned: () => () => {}, pinnedRev: () => net.pinned.size,
  chatPlace: (t: { container: { id: string } }) => t.container.id, markPinned: (p: string) => { net.pinned.add(p); },
  chatListRealm: (p: string) => ({ here: net.pinned.has(p), realm: 'all' }),
  coreSource: () => ({
    useQueries: (key: string, asks: readonly { target: { container: { id: string } } }[], o: { enabled: boolean }) => asks.map((a) => {
      const id = `${key}:${a.target.container.id}`;
      const read = net.reads.get(id) ?? { isError: false, isFetching: false, refetch: () => { net.sent.push(id); } };
      if (o.enabled && (!read.data || Date.now() - read.dataUpdatedAt! > 15_000) &&!read.isError && !read.isFetching) { read.isFetching = true; net.sent.push(id); }
      net.reads.set(id, read);
      return { ...read };
    }),
  }),
}));

const hosts = (n: number): Host[] => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, project: 'p', name: `n${i}`, node: 's1' }));
const answer = (id: string, more: Partial<Read> = { data: { sessions: [] } }) => net.reads.set(`chats.sessions:${id}`, { ...net.reads.get(`chats.sessions:${id}`)!, isFetching: false, dataUpdatedAt: Date.now(), ...more });
const start = (n: number) => renderHook(({ asked }) => useMoreChats(hosts(n), asked), { initialProps: { asked: 0 } });
const ids = () => net.sent.map((x) => x.split(':')[1]);

beforeEach(() => { net.reads.clear(); net.sent.length = 0; net.pinned.clear(); });

describe('chats on more computers', () => {
  it('none where the shell reads them all', () => {
    expect(start(READ_MAX).result.current).toEqual({ left: 0, reading: false });
  });

  it('counts them and asks for nothing until it is asked, then for some at a time', () => {
    const { result, rerender } = start(READ_MAX + 11);
    expect(result.current).toEqual({ left: 11, reading: false });
    expect(net.sent).toEqual([]);
    rerender({ asked: 1 });
    rerender({ asked: 1 });
    // The one in use (c9) is among those the shell reads itself.
    expect(ids()).toEqual(['c7', 'c8', 'c10', 'c11', 'c12', 'c13', 'c14', 'c15']);
    expect(result.current).toEqual({ left: 11, reading: true });
    for (const id of ids()) answer(id!);
    rerender({ asked: 1 });
    expect(ids().slice(READ_MAX)).toEqual(['c16', 'c17', 'c18']);
    for (const id of ids().slice(READ_MAX)) answer(id!);
    rerender({ asked: 1 });
    expect(result.current).toEqual({ left: 0, reading: false });
  });

  it('one that failed stays in the count and is read again when asked again', () => {
    const { result, rerender } = start(READ_MAX + 1);
    rerender({ asked: 1 });
    answer('c8', { isError: true, error: { code: 'down' } });
    rerender({ asked: 1 });
    expect(result.current).toEqual({ left: 1, reading: false });
    net.sent.length = 0;
    rerender({ asked: 2 });
    expect(ids()).toEqual(['c8']);
  });

  it('an answer from long ago counts as none: it is offered, and read, again', () => {
    const { result, rerender } = start(READ_MAX + 1);
    answer('c8', { data: { sessions: [] }, dataUpdatedAt: Date.now() - NOW_MS - 1 });
    rerender({ asked: 0 });
    expect(result.current).toEqual({ left: 1, reading: false });
    expect(net.sent).toEqual([]);
    rerender({ asked: 1 });
    expect(ids()).toEqual(['c8']);
    answer('c8');
    rerender({ asked: 1 });
    expect(result.current).toEqual({ left: 0, reading: false });
  });

  it('an agent that refuses all realms is asked for its own', () => {
    const { result, rerender } = start(READ_MAX + 1);
    rerender({ asked: 1 });
    act(() => { answer('c8', { isError: true, error: { code: 'realm_scope_unsupported' } }); rerender({ asked: 1 }); });
    rerender({ asked: 1 });
    expect(net.sent.at(-1)).toBe('chats.sessionsHere:c8');
    expect(result.current.reading).toBe(true);
  });
});
