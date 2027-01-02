// The overview's line about new versions: one computer has its own, several share one. A restart that was pressed in its own line stays there
// when another computer needs one too; else the press that still waits would be dropped with its line.
// drawn: which line keeps the press is remembered from one drawing to the next, which only a mounted hook goes through
import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { NeedItem, NewVersion } from '../logic';

const core = vi.hoisted(() => ({ at: {} as Record<string, string>, heard: new Set<() => void>() }));
vi.mock('@core', async (load) => ({
  ...(await load<object>()),
  restartView: (id: string) => ({ at: core.at[id] ?? 'idle' }),
  subscribeRestart: (l: () => void) => { core.heard.add(l); return () => { core.heard.delete(l); }; },
}));
import { stillAsked, useVersionItems } from './useVersions';

const computer = (id: string): NewVersion => ({ id, name: id, handle: id, target: null, fact: { id } }) as unknown as NewVersion;
const line = (...ids: string[]): NeedItem => ({ key: 'version', count: ids.length, versions: ids.map(computer), scope: 'realm', tone: 'warn', ...(ids.length === 1 ? { name: ids[0]! } : {}) });
const drawn = (items: readonly NeedItem[]) => items.map((i) => i.versions!.map((v) => v.id).join('+'));
const press = (id: string, at: string) => act(() => { core.at[id] = at; for (const l of core.heard) l(); });

beforeEach(() => { core.at = {}; core.heard.clear(); });

it('one has its own line, several share one', () => {
  expect(drawn(renderHook(() => useVersionItems(line('atlas'))).result.current)).toEqual(['atlas']);
  expect(drawn(renderHook(() => useVersionItems(line('atlas', 'ember'))).result.current)).toEqual(['atlas+ember']);
  expect(drawn(renderHook(() => useVersionItems(undefined)).result.current)).toEqual([]);
});

it('a restart that goes on keeps its line when others need one too, and joins them once it is over', () => {
  const { result, rerender } = renderHook((item: NeedItem) => useVersionItems(item), { initialProps: line('atlas') });
  press('atlas', 'working');
  rerender(line('atlas', 'ember'));
  expect(drawn(result.current)).toEqual(['atlas', 'ember']);
  // Never both at once: the other one goes through the window for several, which waits for the first.
  expect(result.current.map((i) => i.several ?? false)).toEqual([false, true]);
  expect(result.current[1]).toMatchObject({ count: 1, name: 'ember' });
  rerender(line('atlas', 'ember', 'sol'));
  expect(drawn(result.current)).toEqual(['atlas', 'ember+sol']);
  expect(result.current[1]).toMatchObject({ count: 2, name: undefined });
  press('atlas', 'idle');
  expect(drawn(result.current)).toEqual(['atlas+ember+sol']);
});

it('restarts pressed in the window for several do not take its line away', () => {
  const { result } = renderHook(() => useVersionItems(line('atlas', 'ember')));
  press('atlas', 'working');
  expect(drawn(result.current)).toEqual(['atlas+ember']);
});

it('is not asked for any more while it restarts', () => {
  expect(stillAsked(line('atlas'))).toMatchObject({ count: 1 });
  core.at.atlas = 'working';
  expect(stillAsked(line('atlas'))).toBeNull();
  expect(stillAsked(line('atlas', 'ember'))).toMatchObject({ count: 1, name: 'ember' });
  const other: NeedItem = { key: 'chats', count: 1, scope: 'realm', tone: 'warn' };
  expect(stillAsked(other)).toBe(other);
});
