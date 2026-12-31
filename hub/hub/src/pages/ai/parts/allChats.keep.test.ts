// Which running computers' chats are read stays steady: going from one Bot or chat to another on computers beyond the first few drops no
// computer the person was just on.
import { describe, expect, it } from 'vitest';
import { recentComputers, recentFirst } from '@core';
import { ALL_MAX, followedComputers, restedRows, type AllComputer } from './allChats.logic';
import type { ChatRow } from './chats.logic';

const all: AllComputer[] = Array.from({ length: 40 }, (_, i) => ({ id: `k${i}`, name: `K${i}`, project: 'p1', server: 'sg-1', status: 'running' }));
/** The person opens these one after the other; the computers read after each. */
const walk = (ids: readonly string[]) => ids.map((id) => followedComputers(all, id, ALL_MAX, recentComputers(id)).filter((f) => f.read).map((f) => f.computer.id));

describe('the computers that are read, while the person goes about', () => {
  it('another computer joins and one that nobody opened makes room', () => {
    const [first, second, third, back] = walk(['k0', 'k20', 'k30', 'k20']) as [string[], string[], string[], string[]];
    expect(first).toHaveLength(ALL_MAX);
    expect(second).toEqual(expect.arrayContaining(['k0', 'k20']));
    expect(first.filter((id) => !second.includes(id))).toEqual([`k${ALL_MAX - 1}`]);
    expect(third).toEqual(expect.arrayContaining(['k0', 'k20', 'k30']));
    // Back on one that is read already: nothing is dropped and nothing is read anew.
    expect(new Set(back)).toEqual(new Set(third));
  });

  it('never more than the limit, however many were opened', () => {
    for (const reads of walk(all.map((c) => c.id))) expect(reads).toHaveLength(ALL_MAX);
  });

  it('a recent one that is gone or stopped takes no place', () => {
    const stopped = all.map((c) => (c.id === 'k20' ? { ...c, status: 'stopped' } : c)).filter((c) => c.id !== 'k21');
    const reads = followedComputers(stopped, 'k5', ALL_MAX, ['k5', 'k21', 'k20']).filter((f) => f.read).map((f) => f.computer.id);
    expect(reads).toHaveLength(ALL_MAX);
    expect(reads).not.toContain('k20');
    expect(recentFirst(stopped, ['k21', 'k5'])[0]!.id).toBe('k5');
  });

  it('the rows of one that made room keep their age, and no longer say that they wait or work', () => {
    const now = Date.now(), row = (o: Partial<ChatRow>) => ({ key: 'r', at: now, group: 'today', mark: null, title: 'x', ...o }) as ChatRow;
    const [needs, runs, ended] = restedRows([row({ group: 'needs', mark: 'needs' }), row({ mark: 'running' }), row({ mark: 'ended' })], now) as [ChatRow, ChatRow, ChatRow];
    expect([needs.mark, needs.group, needs.at]).toEqual([null, 'today', now]);
    expect(runs.mark).toBeNull();
    expect(ended.mark).toBe('ended');
  });
});
