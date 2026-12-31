// "The panel's own chat waits" beside the waiting dot: only for the computer, project and realm shown, only while a chat of this page asks
// there, and not when the list of waiting chats names that chat already. The registry answers; the menu makes no engine and imports none.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bindAskRegistry, type AskPlace, type AskRegistryReads } from '../ask/dockState';
import { usePanelWaiting } from './menuWork';

const world = vi.hoisted(() => ({
  core: { account: 'a' as string | null, realm: 'r1', loggingOut: false, target: { project: { id: 'p1' } } as { project: { id: string } } | null },
  data: { computerId: 'c1', waitingChats: [] as { id: string; realm: string; sid: string }[] },
}));
vi.mock('./context', async (load) => ({ ...(await load<object>()), useShellData: () => world.data }));
vi.mock('@core', async (load) => ({ ...(await load<object>()), useCore: () => world.core }));

let gate: string | null;
let asked: AskPlace[];
const followers = new Set<() => void>();
const reads: AskRegistryReads = {
  anyWaiting: () => gate !== null,
  gateIn: (at) => { asked.push(at); return at.account === 'a' && at.project === 'p1' && at.computer === 'c1' && at.realm === 'r1' ? gate : null; },
  activitySource: () => { throw new Error('not asked here'); },
  slotKey: () => '', subscribeAll: (l) => { followers.add(l); return () => { followers.delete(l); }; }, version: () => 0,
};
const waits = (dot = true) => renderHook(() => usePanelWaiting(dot)).result;

beforeEach(() => {
  gate = 'r1/s-1';
  asked = [];
  world.core = { account: 'a', realm: 'r1', loggingOut: false, target: { project: { id: 'p1' } } };
  world.data = { computerId: 'c1', waitingChats: [] };
  bindAskRegistry(reads);
});
afterEach(() => bindAskRegistry({ ...reads, anyWaiting: () => false, gateIn: () => null }));

it('says it for the chat of the place shown, and stops when that chat has its answer', () => {
  const now = waits();
  expect(now.current).toBe(true);
  act(() => { gate = null; for (const l of [...followers]) l(); });
  expect(now.current).toBe(false);
});

it('another computer, project or realm does not count', () => {
  world.data = { ...world.data, computerId: 'c2' };
  expect(waits().current).toBe(false);
  world.data = { ...world.data, computerId: 'c1' };
  world.core = { ...world.core, target: { project: { id: 'p2' } } };
  expect(waits().current).toBe(false);
  world.core = { ...world.core, target: { project: { id: 'p1' } }, realm: 'all' };
  expect(waits().current).toBe(false);
});

it('a chat that the list of waiting chats names is not said twice; another chat, realm or computer there takes nothing away', () => {
  world.data = { computerId: 'c1', waitingChats: [{ id: 'c1', realm: 'r1', sid: 's-1' }] };
  expect(waits().current).toBe(false);
  world.data = { computerId: 'c1', waitingChats: [{ id: 'c1', realm: 'r1', sid: 's-2' }, { id: 'c1', realm: 'r2', sid: 's-1' }, { id: 'c2', realm: 'r1', sid: 's-1' }] };
  expect(waits().current).toBe(true);
});

it('asks nothing without the dot, an account, a computer or its address, or while signing out', () => {
  expect(waits(false).current).toBe(false);
  world.core = { ...world.core, loggingOut: true };
  expect(waits().current).toBe(false);
  world.core = { ...world.core, loggingOut: false, account: null };
  expect(waits().current).toBe(false);
  world.core = { ...world.core, account: 'a', target: null };
  expect(waits().current).toBe(false);
  world.core = { ...world.core, target: { project: { id: 'p1' } } };
  world.data = { ...world.data, computerId: '' };
  expect(waits().current).toBe(false);
  expect(asked).toEqual([]);
});
