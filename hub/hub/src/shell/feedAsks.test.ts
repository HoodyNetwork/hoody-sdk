// The number of Feeds with an open question that Home and its number in the menu share (feedAsks.ts).
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShellData } from './context';
import { capFeedAsks, sayFeedAsks, useFeedAsks, useFeedAsksAt } from './feedAsks';
import { homeNeeds } from './homeNeeds';

interface Place { account: string | null; realm: string; target: { container: { id: string } } | null }
const world = vi.hoisted(() => ({ core: { account: 'me', realm: 'all', target: { container: { id: 'a' } } } as Place, purge: [] as (() => void)[] }));
vi.mock('@core', async (load) => ({ ...(await load<object>()), useCore: () => world.core, onAuthPurge: (fn: () => void) => { world.purge.push(fn); return () => {}; } }));

const start = world.core;
const signOut = () => act(() => world.purge.forEach((fn) => fn()));
const home = () => renderHook(() => ({ at: useFeedAsksAt(), count: useFeedAsks() }));
beforeEach(() => { world.core = start; });
afterEach(signOut);

describe('feedAsks', () => {
  it('holds for the account, the computer and the realm it was read in, and for no other', () => {
    const page = home();
    expect(page.result.current.count).toBe(0);
    act(() => sayFeedAsks(page.result.current.at, 2));
    expect(page.result.current.count).toBe(2);
    for (const other of [{ ...start, account: 'you' }, { ...start, realm: 'work' }, { ...start, target: { container: { id: 'b' } } }, { ...start, account: null }, { ...start, target: null }]) {
      world.core = other;
      page.rerender();
      expect(page.result.current.count).toBe(0);
    }
    world.core = start;
    page.rerender();
    expect(page.result.current.count).toBe(2);
  });

  it('is gone after a sign-out, also when the same account comes back', () => {
    const page = home();
    act(() => sayFeedAsks(page.result.current.at, 2));
    signOut();
    expect(page.result.current.count).toBe(0);
  });

  it('a list read later only lowers it: what Home does not draw is not counted', () => {
    const page = home();
    const here = page.result.current.at;
    act(() => sayFeedAsks(here, 2));
    act(() => capFeedAsks(here, 5));
    expect(page.result.current.count).toBe(2);
    act(() => capFeedAsks('elsewhere', 0));
    expect(page.result.current.count).toBe(2);
    act(() => capFeedAsks(here, 1));
    expect(page.result.current.count).toBe(1);
  });

  it("Home's number in the menu holds them", () => {
    const data: ShellData = { realms: [], realmId: 'all', computers: [], botsWaiting: 1 };
    expect(homeNeeds(data, 0, 0, 2)).toMatchObject({ chats: 3, all: 3 });
  });
});
