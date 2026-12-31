// "Working now" and the chats of the side panel: those no list names stand in one row, and each of them counts. One that a list names,
// as working or as waiting, stands in its own row and is not counted again; another chat of the same computer takes nothing away.
import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const now = vi.hoisted(() => ({ side: [] as string[], listed: [] as { sid: string; waiting?: boolean }[], waiting: [] as string[] }));
const at = { id: 'one', name: 'atlas', project: 'p', status: 'running' };
vi.mock('../../context', async (load) => ({ ...(await load<object>()), useShellData: () => ({ computers: [at], computerId: 'one', realmId: 'r', waitingChats: now.waiting.map((sid) => ({ id: 'one', computer: 'atlas', realm: 'global', sid, title: sid })) }) }));
vi.mock('../../pageLinks', async (load) => ({ ...(await load<object>()), usePageLink: (id: string) => (id === 'ai' ? { href: '/ai' } : undefined) }));
vi.mock('../../menuWork', async (load) => ({ ...(await load<object>()), useMenuBots: () => [], usePanelWaiting: () => false,
  useAllMenuChats: () => now.listed.map((c) => ({ tail: `/c/${c.sid}?computer=atlas&realm=global`, title: c.sid, active: true, waiting: !!c.waiting, computer: at, provider: 'claude' })) }));
vi.mock('../../../ask', async (load) => ({ ...(await load<object>()), useAskWaiting: () => false,
  useAskActivityLabel: () => ({ activity: { running: now.side.length, waiting: 0, by: {}, now: now.side.map((sid) => `global/${sid}`) }, label: '' }) }));
vi.mock('@core', async (load) => ({ ...(await load<object>()), useBotsAwaitingDecision: () => ({ gates: new Map() }) }));
import strings from './strings.en.json';
import { useNow, workCount } from './useNow';

const read = () => {
  const { works, working } = renderHook(() => useNow()).result.current;
  expect(working).toBe(workCount(works));
  return { rows: works.map((w) => w.name), working, many: works.find((w) => w.key === 'dock')?.kind === 'chat' ? (works.find((w) => w.key === 'dock') as { many?: number }).many : undefined };
};
beforeEach(() => Object.assign(now, { side: [], listed: [], waiting: [] }));

it('three chats of the side panel that no list names are one row and count as three', () => {
  now.side = ['a', 'b', 'c'];
  expect(read()).toEqual({ rows: [strings.side], working: 3, many: 3 });
});

it('one that the list names stands there alone', () => {
  now.side = ['a', 'b'];
  now.listed = [{ sid: 'a' }];
  expect(read()).toEqual({ rows: ['a', strings.side], working: 2, many: 1 });
});

it('a chat of the AI page takes none of the side panel away', () => {
  now.side = ['a'];
  now.listed = [{ sid: 'other' }];
  expect(read()).toEqual({ rows: ['other', strings.side], working: 2, many: 1 });
});

it('one that waits for the person is told there and not as working too', () => {
  now.side = ['a'];
  now.waiting = ['a'];
  const { needs } = renderHook(() => useNow()).result.current;
  expect(needs.map((n) => [n.name, n.kind === 'chat' ? n.chat?.ref.sid : ''])).toEqual([['a', 'a']]);
  expect(read()).toEqual({ rows: [], working: 0, many: undefined });
});
