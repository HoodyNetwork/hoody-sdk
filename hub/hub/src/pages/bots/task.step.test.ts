// A task's "now" (its current step) and its other live facts, read from the agent's delegate row at the boundary: real agent
// shapes (the row its delegates route answers), one malformed row per field read, and a closed task that carries none.
import { describe, expect, it } from 'vitest';
import { delegateOf, taskStepOf } from './data';

const SINCE = '2026-10-08T10:31:02Z';
const open = (extra: Record<string, unknown> = {}) => ({
  session_id: '9a1be4c07d2f4c11', computer: '', agent: '', title: 'fix the flaky test', model: 'hoody-ai/hoody-free', backend: 'llm',
  delegated_agent: '', state: 'open', opened_at: '2026-10-08T10:30:40Z', last_turn_id: 'turn-p2m7-1', open_gates: [], route: { mode: 'off' }, ...extra,
});

describe('taskStepOf', () => {
  it('reads each kind the agent sends, the tool only on kind tool', () => {
    expect(taskStepOf({ kind: 'model', since: SINCE })).toEqual({ kind: 'model', tool: '', since: SINCE });
    expect(taskStepOf({ kind: 'tool', tool: 'bash', since: SINCE })).toEqual({ kind: 'tool', tool: 'bash', since: SINCE });
    expect(taskStepOf({ kind: 'tool', since: SINCE })).toEqual({ kind: 'tool', tool: '', since: SINCE });
    expect(taskStepOf({ kind: 'gate', since: SINCE })).toEqual({ kind: 'gate', tool: '', since: SINCE });
    expect(taskStepOf({ kind: 'idle', since: SINCE })).toEqual({ kind: 'idle', tool: '', since: SINCE });
    // A tool named on another kind is not shown as one.
    expect(taskStepOf({ kind: 'model', tool: 'bash', since: SINCE })).toEqual({ kind: 'model', tool: '', since: SINCE });
  });

  it('reads nothing from a malformed step', () => {
    for (const bad of [undefined, null, 'tool', [], { since: SINCE }, { kind: 'thinking', since: SINCE }, { kind: 1, since: SINCE }, { kind: 'tool' },
      { kind: 'tool', since: 'soon' }, { kind: 'tool', since: 12 }, { kind: 'tool', tool: 3, since: SINCE }]) {
      expect(taskStepOf(bad)).toBeUndefined();
    }
  });
});

describe('delegateOf: the live facts', () => {
  it('an open task carries its step, how many approvals it waits on and its last report', () => {
    const d = delegateOf(open({ current_step: { kind: 'tool', tool: 'bash', since: SINCE }, last_report: 'done: the test passes now' }));
    expect(d.now).toEqual({ kind: 'tool', tool: 'bash', since: SINCE });
    expect(d.asks).toEqual([]);
    expect(d.lastReport).toBe('done: the test passes now');
    expect(d.state).toBe('working');
  });

  it('keeps every open request with its kind, the summary is the first one', () => {
    const d = delegateOf(open({ current_step: { kind: 'gate', since: SINCE }, open_gates: [
      { gate_id: 'gate-k3x9-2', type: 'confirm', summary: 'bash: go test ./...', generation: 2 },
      { gate_id: 'gate-k3x9-3', type: 'question', summary: 'Which branch?', generation: 1 },
      { gate_id: 'gate-k3x9-4', type: 'vote', summary: 'Pick one', generation: 1 },
    ] }));
    expect(d.state).toBe('waiting');
    expect(d.asks).toEqual([
      { id: 'gate-k3x9-2', kind: 'approval', summary: 'bash: go test ./...' },
      { id: 'gate-k3x9-3', kind: 'question', summary: 'Which branch?' },
      { id: 'gate-k3x9-4', kind: 'other', summary: 'Pick one' },
    ]);
    expect(d.waitingOn).toBe('bash: go test ./...');
    expect(d.now?.kind).toBe('gate');
  });

  it('an open task is idle only when its session said so; with no step (not answered in time) it counts as at work', () => {
    expect(delegateOf(open({ current_step: { kind: 'idle', since: SINCE } })).state).toBe('idle');
    expect(delegateOf(open({})).state).toBe('working');
    expect(delegateOf(open({ current_step: { kind: 'model', since: SINCE } })).state).toBe('working');
    // A gate step whose request is not in the list yet waits all the same.
    expect(delegateOf(open({ current_step: { kind: 'gate', since: SINCE } })).state).toBe('waiting');
  });

  it('a step it cannot read, or no report, leaves those facts out', () => {
    const d = delegateOf(open({ current_step: { kind: 'tool', since: 'later' } }));
    expect(d.now).toBeUndefined();
    expect('lastReport' in d).toBe(false);
  });

  it('a closed task carries no step and waits on nothing, even when the row names them', () => {
    const d = delegateOf(open({ state: 'closed', current_step: { kind: 'tool', tool: 'bash', since: SINCE }, open_gates: [{ gate_id: 'g', type: 'confirm', summary: 's', generation: 1 }], last_report: 'failed: out of memory' }));
    expect(d.state).toBe('closed');
    expect(d.now).toBeUndefined();
    expect(d.asks).toBeUndefined();
    expect(d.waitingOn).toBeNull();
    expect(d.lastReport).toBe('failed: out of memory');
  });
});
