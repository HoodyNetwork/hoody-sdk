// A list that was read once, long before the others, still names its chats but no longer says which of them work or wait.
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useAllMenuChats } from './menuWork';
import { NOW_MS, READ_MAX } from './waitingChats';

type Heeds = (rows: readonly { data: unknown; isError: boolean; dataUpdatedAt: number }[]) => unknown;
const world = vi.hoisted(() => ({ readAt: {} as Record<string, number>, asks: new Set<string>(), heeds: {} as Record<string, Heeds>, here: new Set<string>() }));
vi.mock('./context', async (load) => ({
  ...(await load<object>()),
  useShellData: () => ({ openGates: world.asks, chatHosts: Object.keys(world.readAt).map((id) => ({ id, project: 'p', name: id, node: 's1' })) }),
}));
vi.mock('@core', async (load) => ({
  ...(await load<object>()),
  useCore: () => ({ account: 'a', realm: 'all', loggingOut: false }),
  useAgentBackoffRev: () => 0, agentHeld: () => false, onPinned: () => () => {}, pinnedRev: () => 0,
  chatPlace: (t: { container: { id: string } }) => t.container.id, chatListRealm: (place: string) => ({ here: world.here.has(place), realm: 'all' }),
  coreSource: () => ({
    useQueries: (key: string, asks: readonly { target: { container: { id: string } } }[], o: { heeds: Heeds }) => (world.heeds[key] = o.heeds, asks).map(({ target: { container: { id } } }) => ({
      isError: false, dataUpdatedAt: world.readAt[id],
      data: { total: 1, sessions: [{ id: `s-${id}`, realm: 'global', cwd: '/', name: `Chat ${id}`, startedAt: 1, lastAt: 1, claude: false, state: 'running', pendingGate: true, origin: null }] },
    })),
  }),
}));

/** As many computers as the shell reads by itself, so that those named after them are not among them. */
const own = (at: (i: number) => number) => Object.fromEntries(Array.from({ length: READ_MAX }, (_, i) => [`own${i}`, at(i)]));
const now = () => Object.fromEntries(renderHook(() => useAllMenuChats()).result.current.map((c) => [c.computer.id, [c.title, c.waiting, c.active]]));

it('an old reading says nothing of now, the chat stays', () => {
  world.readAt = { ...own(() => 10_000_000), near: 10_000_000 - NOW_MS, old: 10_000_000 - NOW_MS - 1 };
  expect(now()).toMatchObject({ own0: ['Chat own0', true, true], near: ['Chat near', true, true], old: ['Chat old', false, false] });
});

it('a chat that is open here and asks is known without the list', () => {
  world.readAt = { ...own(() => 10_000_000), old: 1 };
  world.asks = new Set(['old|global/s-old']);
  expect(now()['old']).toEqual(['Chat old', true, true]);
});

it('an equal answer matters only when it makes another list old, also one of the other set of reads', () => {
  world.asks = new Set();
  world.here = new Set(['plain']);
  world.readAt = { ...own(() => 10_000_000), plain: 10_000_000 - NOW_MS + 30_000 };
  renderHook(() => useAllMenuChats());
  const wide = world.heeds['chats.sessions']!;
  const rows = (at: number) => Array.from({ length: READ_MAX }, () => ({ data: {}, isError: false, dataUpdatedAt: at }));
  const took = wide(rows(10_000_000));
  expect(wide(rows(10_000_000 + 30_000))).toBe(took);
  expect(wide(rows(10_000_000 + 60_000))).not.toBe(took);
  world.here = new Set();
});

it('a page that was hidden is shown again: the first of the shell\'s own readings to come back makes no other one old', () => {
  world.asks = new Set();
  world.readAt = own((i) => (i === 3 ? 10_000_000 : 1));
  expect(Object.values(now()).filter(([, , active]) => active)).toHaveLength(READ_MAX);
});
