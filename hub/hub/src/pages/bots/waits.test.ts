import type { GateEntry } from '@kit';
import { describe, expect, it } from 'vitest';
import type { Delegate, TaskAsk } from './data';
import { askGate, besideWait, gateFor, gateWhat, leaveOut, notLeft, shownWait, stillWaits, waitItems, type LeftOut } from './waits';

const ask = (id: string, over: Partial<TaskAsk> = {}): TaskAsk => ({ id, kind: 'approval', summary: 'bash: npm test', ...over });
const task = (sessionId: string, asks: TaskAsk[] | undefined, state: Delegate['state'] = 'waiting') => ({ sessionId, title: sessionId, state, asks }) as unknown as Delegate;
const entry = (id: string) => ({ ref: { id, generation: 1 } }) as unknown as GateEntry;

describe('what waits at one Bot', () => {
  const tasks = [task('a', [ask('g1'), ask('g2')]), task('b', []), task('c', undefined, 'working'), task('d', [ask('g1')], 'closed'), task('e', [ask('g1')])];
  it('is its own request, then each open task\'s; two tasks may use the same number', () => {
    expect(waitItems('own', tasks).map((x) => x.key)).toEqual(['own', 'task:a:g1', 'task:a:g2', 'task:e:g1']);
    expect(waitItems('', []).length).toBe(0);
  });
  it('keeps the card a person reads when another request arrives, and goes on when it is answered', () => {
    const before = waitItems('', tasks), after = waitItems('own', tasks);
    expect(shownWait(before, '')).toBe('task:a:g1');
    expect(shownWait(after, 'task:a:g1')).toBe('task:a:g1');
    expect(shownWait(after, 'task:gone')).toBe('own');
    expect(shownWait([], 'own')).toBe('');
  });
  it('goes on to the request its card had gone on to, never to another one\'s', () => {
    const later = [task('z', [ask('g1')]), task('a', [ask('g3')])];
    expect(shownWait(waitItems('', later), 'task:a:g1', 'task:a:g3')).toBe('task:a:g3');
    expect(shownWait(waitItems('', later), 'task:a:g1')).toBe('task:z:g1');
  });
  it('unsent words are kept for what still waits, by the whole number of the request', () => {
    const all = waitItems('c~r~chief:g1:2', [task('a', [ask('g1')])]);
    const kept = (key: string, now = '') => stillWaits(all, now, key);
    expect([kept('c~r~chief:g1:2'), kept('task:a:g1:4')]).toEqual([true, true]);
    expect([kept('c~r~chief:g1:3'), kept('task:a:g11:1'), kept('task:b:g1:1')]).toEqual([false, false, false]);
    expect(kept('task:a:g2:1', 'task:a:g2')).toBe(true);
  });
  it('goes round at both ends', () => {
    const all = waitItems('own', tasks);
    expect([besideWait(all, 'own', -1), besideWait(all, 'task:e:g1', 1), besideWait(all, 'own', 1)]).toEqual(['task:e:g1', 'own', 'task:a:g1']);
  });
});

describe('the request of a task\'s conversation', () => {
  it('is the one of its number; else the one its row does not name yet; never another one its row names', () => {
    const t = task('a', [ask('g1'), ask('g2')]);
    expect(gateFor([entry('g2'), entry('g1')], ask('g1'), t)?.ref.id).toBe('g1');
    expect(gateFor([entry('g3')], ask('g1'), t)?.ref.id).toBe('g3');
    expect(gateFor([entry('g2')], ask('g1'), t)).toBeUndefined();
  });
  it('reads in one line as the command, without the tool before it, or as the question', () => {
    expect(gateWhat(askGate(ask('g1')))).toBe('npm test');
    expect(gateWhat(askGate(ask('g1', { kind: 'question', summary: 'Which branch?' })))).toBe('Which branch?');
  });
});

describe('requests that are gone in their conversation', () => {
  const items = [{ k: 'own' as const, key: 'a' }, { k: 'own' as const, key: 'b' }, { k: 'own' as const, key: 'c' }];
  const keys = (left: LeftOut, readAt: number) => notLeft(items, left, readAt).map((x) => x.key);

  it('two at once are both left out until the list is read again', () => {
    const one = leaveOut(new Map(), 'a', 100, 5000)!;
    const both = leaveOut(one, 'b', 101, 5000)!;
    expect(keys(both, 90)).toEqual(['c']);
    expect(keys(both, 102)).toEqual(['a', 'b', 'c']);
  });

  it('one the new list still names is not asked for in a loop', () => {
    const left = leaveOut(new Map(), 'a', 100, 5000)!;
    expect(leaveOut(left, 'a', 2000, 5000)).toBeNull();
    expect(leaveOut(left, 'a', 5100, 5000)?.get('a')).toBe(5100);
  });
});
