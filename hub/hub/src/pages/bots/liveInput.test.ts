// What the Bots page hands to the live status: only what it already holds, and nothing it does not know.
import { describe, expect, it } from 'vitest';
import type { RunView } from '@ask/io';
import type { Delegate, LogRow } from './data';
import { liveInputOf, liveTaskOf, pastTasksOf } from './liveInput';

const task = (o: Partial<Delegate> = {}): Delegate => ({ sessionId: 's1', title: 'Fix tests', state: 'working', computerId: 'c1', model: 'm', waitingOn: null, startedAt: '2026-12-21T10:00:00Z', ...o });
const report = (sessionId: string, at: string): LogRow => ({ seq: 1, kind: 'report', text: 'done', at, raw: null, delegateTitle: null, sessionId, sender: null } as LogRow);
const run = (o: Partial<RunView> = {}): RunView => ({ id: 'r', name: 'nightly', state: 'running', step: 'x', idx: 3, total: 5, again: false, seen: [], nums: [], open: [3], spoke: false, command: false, ms: null, ...o } as RunView);

describe('the task the line speaks of', () => {
  it('is the first at work; none while they wait, idle or are not read', () => {
    expect(liveTaskOf([task({ sessionId: 'i', state: 'idle' }), task({ sessionId: 'w' }), task({ sessionId: 'w2' })])?.sessionId).toBe('w');
    expect(liveTaskOf([task({ state: 'waiting' })])).toBeNull();
    expect(liveTaskOf(undefined)).toBeNull();
  });
});

describe('its facts', () => {
  const f = { bot: 'u1', tasks: [], onScreen: true };
  it('the step, the times and the title', () => {
    expect(liveInputOf(f, task({ now: { kind: 'tool', tool: 'bash', since: '2026-12-21T10:05:00Z' } }))).toEqual({
      bot: 'u1', task: 's1', title: 'Fix tests', startedAt: Date.parse('2026-12-21T10:00:00Z'), step: { kind: 'tool', tool: 'bash', since: Date.parse('2026-12-21T10:05:00Z') }, steps: null, past: [], onScreen: true,
    });
    expect(liveInputOf(f, null)).toBeNull();
    expect(liveInputOf(f, task({ startedAt: 'x' }))).toMatchObject({ startedAt: null, step: null });
  });
  it('a workflow\'s steps, only when its place says how far it is', () => {
    const steps = (r: RunView) => liveInputOf(f, task({ now: { kind: 'tool', tool: 'run_workflow', since: '2026-12-21T10:05:00Z', run: r } }))?.steps;
    expect(steps(run())).toEqual({ done: 2, total: 5, since: Date.parse('2026-12-21T10:05:00Z') });
    for (const r of [run({ again: true }), run({ open: [2, 3] }), run({ total: 0 }), run({ idx: 0 })]) expect(steps(r)).toBeNull();
  });
});

describe('earlier tasks', () => {
  it('end with their first report, else when they went idle; others are left out; newest first', () => {
    const tasks = [
      task({ sessionId: 'now' }),
      task({ sessionId: 'idle', state: 'idle', now: { kind: 'idle', tool: '', since: '2026-12-21T10:06:00Z' } }),
      task({ sessionId: 'untold', state: 'idle' }),
    ];
    const finished = [task({ sessionId: 'done', state: 'closed' }), task({ sessionId: 'silent', state: 'closed' }), task({ sessionId: 'bad', state: 'closed', startedAt: '' })];
    const log = [report('done', '2026-12-21T10:30:00Z'), report('done', '2026-12-21T10:12:00Z'), report('bad', '2026-12-21T10:12:00Z')];
    expect(pastTasksOf({ tasks, finished, log }, 'now')).toEqual([{ id: 'done', title: 'Fix tests', minutes: 12 }, { id: 'idle', title: 'Fix tests', minutes: 6 }]);
  });
});
