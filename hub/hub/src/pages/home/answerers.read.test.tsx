// Vitest: what Home's box knows of lists that were not read (parts/answerers.ts): a computer that failed, is held or is not told yet is
// never taken for one without Bots.
import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

interface Read { data?: { computerId: string; bots: unknown[]; items: unknown[] }; isError: boolean }
const st = vi.hoisted(() => ({
  shell: {} as Record<string, unknown>, held: [] as string[], reads: {} as Record<string, unknown>,
}));
vi.mock('@core', async (real) => ({
  ...(await real<object>()),
  coreSource: () => ({ useQueries: (_: string, ids: (string | { target: { container: { id: string } } })[]) => ids.map((x) => (typeof x === 'string' ? st.reads[x] : st.reads[`chats:${x.target.container.id}`]) ?? { isError: false }) }),
  agentHeld: (t: { container: { id: string } }) => st.held.includes(t.container.id),
  useAgentBackoffRev: () => 0,
  useCore: () => ({ account: 'a', loggingOut: false, realm: 'all' }),
}));
vi.mock('@kit/hooks', async (real) => ({ ...(await real<object>()), useShellData: () => st.shell }));
import { PATIENCE } from '@core';
import { useAnswerers } from './parts/answerers';

const read = (id: string): Read => ({ data: { computerId: id, bots: [], items: [] }, isError: false });
const host = (id: string) => ({ id, project: 'p', addressed: true });
const seen = () => renderHook(() => useAnswerers()).result.current;
const botOn = (c: string) => `bot:${c}~r~mira`;

beforeEach(() => {
  st.shell = { computers: [], botHosts: [host('c1'), host('c2')], chatHosts: [] };
  st.held = [];
  st.reads = { c1: read('c1'), c2: read('c2') };
});

it('every list read: nothing is missing', () => {
  const a = seen();
  expect([a.reading, a.partial, a.unread(botOn('c1'))]).toEqual([false, false, false]);
});
it('one failed: its Bots are not read, the other’s are', () => {
  st.reads.c1 = { isError: true };
  const a = seen();
  expect([a.reading, a.partial, a.unread(botOn('c1')), a.unread(botOn('c2'))]).toEqual([false, true, true, false]);
});
it('one does not answer: it is waited for ten seconds, then the others are enough', () => {
  vi.useFakeTimers();
  st.reads.c1 = { isError: false };
  const { result } = renderHook(() => useAnswerers());
  expect([result.current.reading, result.current.told]).toEqual([true, true]);
  act(() => { vi.advanceTimersByTime(PATIENCE + 100); });
  expect([result.current.reading, result.current.partial, result.current.unread(botOn('c1'))]).toEqual([false, true, true]);
  vi.useRealTimers();
});
it('one failed and is asked again without an answer: it is not waited for anew', () => {
  st.reads.c1 = { isError: false, errorUpdateCount: 1 };
  const a = seen();
  expect([a.reading, a.awaited(botOn('c1')), a.partial, a.unread(botOn('c1'))]).toEqual([false, false, true, true]);
});
it('the chats of one are on their way: they get the same ten seconds of their own, and only once', () => {
  vi.useFakeTimers();
  const chat = 'chat:c1/r/s1';
  st.shell = { ...st.shell, chatHosts: [{ ...host('c1'), name: 'atlas', node: 'n1' }] };
  const { result, rerender } = renderHook(() => useAnswerers());
  expect([result.current.reading, result.current.unread(chat), result.current.awaited(chat), result.current.awaited(botOn('c1'))]).toEqual([false, true, true, false]);
  act(() => { vi.advanceTimersByTime(PATIENCE + 100); });
  expect([result.current.unread(chat), result.current.awaited(chat)]).toEqual([true, false]);
  st.reads['chats:c1'] = { isError: true, errorUpdateCount: 1 };
  rerender();
  st.reads['chats:c1'] = { isError: false, errorUpdateCount: 1 };
  rerender();
  expect([result.current.unread(chat), result.current.awaited(chat)]).toEqual([true, false]);
  vi.useRealTimers();
});
it('the computers are not listed yet: whoever was chosen may still come', () => {
  st.shell = { computers: [], chatHosts: [] };
  expect(seen().awaited(botOn('c1'))).toBe(true);
});
it('one is held, or has no address yet: the same', () => {
  st.held = ['c1'];
  expect([seen().partial, seen().unread(botOn('c1'))]).toEqual([true, true]);
  st.held = [];
  st.shell = { ...st.shell, botHosts: [{ ...host('c1'), addressed: false }, host('c2')] };
  expect([seen().partial, seen().unread(botOn('c1'))]).toEqual([true, true]);
});
it('the computers are not told yet, or could not be read: nothing is known', () => {
  st.shell = { computers: [], chatHosts: [] };
  expect([seen().partial, seen().unread(botOn('c1'))]).toEqual([true, true]);
  st.shell = { computers: [], botHosts: [], chatHosts: [], computersRead: 'unknown' };
  expect([seen().partial, seen().unread(botOn('c1'))]).toEqual([true, true]);
});
it('no computer runs: that is known', () => {
  st.shell = { computers: [], botHosts: [], chatHosts: [] };
  expect([seen().partial, seen().unread(botOn('c1'))]).toEqual([false, false]);
});
