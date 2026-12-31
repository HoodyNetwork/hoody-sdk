// A task's words, pure: which waiting it is, what its row's second line says (requests first, then the step it runs, then its
// last report; never made up), how long its step has run (never a wrong time from a skewed clock), and that a press with a
// key asking for a new tab or window is left to the browser.
import { describe, expect, it } from 'vitest';
import { delegateOf, tasksBusyOf, type Delegate } from './data';
import { backgroundWords, plainPress, taskLineWords, taskTitle } from './parts/taskWords';
import strings from './strings.en.json';
import { backgroundOf, backgroundWordsOf, conversationSaysState, elapsedOf, panelOrderOf, rowActiveTasks, stateWordOf, stepWordOf, taskLineOf, waitKindOf } from './task.logic';

const task = (extra: Partial<Delegate> = {}): Delegate => ({ sessionId: 's1', title: 'Fix tests', state: 'working', computerId: 'c1', model: 'm', waitingOn: null, startedAt: '2026-12-21T10:00:00Z', ...extra });
// A minimal i18next-shaped translate: the English strings, {{x}} filled, _one/_other picked by count.
const t = ((k: string, o: Record<string, unknown> = {}) => {
  const S = strings as Record<string, string>;
  const key = typeof o.count === 'number' && !(k in S) ? `${k}_${o.count === 1 ? 'one' : 'other'}` : k;
  return (S[key] ?? key).replace(/\{\{(\w+)\}\}/g, (_m, n: string) => String(o[n]));
}) as never;
const NOW = Date.parse('2026-12-21T12:00:00Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe('a task that runs a workflow', () => {
  const step = { kind: 'tool', tool: 'run_workflow', since: ago(4 * 60_000) };
  const wf = { name: 'nightly-check', run_id: 'r1' };
  const row = (o: Record<string, unknown>) => delegateOf({ session_id: 's1', title: 'Check', state: 'open', open_gates: [], ...o });
  it('says so without the agent naming it, never "Running a step"', () => {
    expect(taskLineWords(taskLineOf(row({ current_step: step })), t, NOW)).toBe('Running a workflow · 4 min');
  });
  it('names the workflow and its step when the agent does', () => {
    expect(taskLineWords(taskLineOf(row({ current_step: { ...step, workflow: { ...wf, step_id: 'test-step', step_idx: 2, total_steps: 3 } } })), t, NOW)).toBe('Running nightly-check, step 2 of 3 · 4 min');
    expect(taskLineWords(taskLineOf(row({ current_step: { ...step, workflow: { ...wf, step_id: 'test-step' } } })), t, NOW)).toBe('Running nightly-check · 4 min');
    expect(taskLineWords(taskLineOf(row({ current_step: { ...step, workflow: 'x' } })), t, NOW)).toBe('Running a workflow · 4 min');
  });
  it('says how its last one ended, after its own report', () => {
    const idle = { current_step: { kind: 'idle', since: ago(1000) }, last_workflow: { ...wf, status: 'failed', finished_at: ago(1000) } };
    expect(row(idle).lastRun).toMatchObject({ id: 'r1', name: 'nightly-check', state: 'failed' });
    expect(taskLineWords(taskLineOf(row(idle)), t, NOW)).toBe('Workflow nightly-check failed');
    expect(taskLineWords(taskLineOf(row({ ...idle, last_report: 'done' })), t, NOW)).toBe('Last report · done');
    expect(row({ last_workflow: { run_id: 'r1' } })).not.toHaveProperty('lastRun');
  });
});

describe('which waiting a task is in', () => {
  it('approvals only, questions only, or both; a waiting task without its requests is "needs you"', () => {
    expect(waitKindOf([{ id: 'a', kind: 'approval', summary: 'x' }])).toBe('approval');
    expect(waitKindOf([{ id: 'a', kind: 'question', summary: 'x' }])).toBe('question');
    expect(waitKindOf([{ id: 'a', kind: 'approval', summary: 'x' }, { id: 'b', kind: 'question', summary: 'y' }])).toBe('mixed');
    expect(waitKindOf([{ id: 'a', kind: 'other', summary: 'x' }])).toBe('mixed');
    expect(waitKindOf(undefined)).toBe('mixed');
    expect(waitKindOf([])).toBe('mixed');
  });
  it('the state word: a waiting task by what it waits on, the others as they are', () => {
    expect(stateWordOf({ state: 'waiting', asks: [{ id: 'a', kind: 'approval', summary: '' }] })).toBe('waiting');
    expect(stateWordOf({ state: 'waiting', asks: [{ id: 'a', kind: 'question', summary: '' }] })).toBe('question');
    expect(stateWordOf({ state: 'waiting' })).toBe('needsYou');
    for (const s of ['working', 'idle', 'stopping', 'closed'] as const) expect(stateWordOf({ state: s })).toBe(s);
    for (const k of ['work.state.waiting', 'work.state.question', 'work.state.needsYou'] as const) expect(strings[k]).toBeTruthy();
  });
});

describe('the row\'s second line', () => {
  it('a waiting task says its first request and how many more', () => {
    const d = task({ state: 'waiting', waitingOn: 'bash: rm', asks: [{ id: 'a', kind: 'approval', summary: 'bash: rm' }, { id: 'b', kind: 'question', summary: 'Which?' }] });
    expect(taskLineOf(d)).toEqual({ kind: 'asks', summary: 'bash: rm', more: 1 });
    expect(taskLineWords(taskLineOf(d), t, NOW)).toBe('Wants to run a command · 1 more');
    expect(taskLineWords(taskLineOf(task({ state: 'waiting', waitingOn: 'bash: ls', asks: [{ id: 'a', kind: 'approval', summary: 'bash: ls' }] })), t, NOW)).toBe('Wants to run a command');
  });
  it('an older agent\'s waiting task without requests says what it waits on, and nothing when that is not reported', () => {
    expect(taskLineOf(task({ state: 'waiting', waitingOn: 'Run a command' }))).toEqual({ kind: 'asks', summary: 'Run a command', more: 0 });
    expect(taskLineOf(task({ state: 'waiting', waitingOn: null }))).toBeNull();
  });
  it('a working task says its step in words with how long, never the tool\'s own name', () => {
    expect(taskLineWords(taskLineOf(task({ now: { kind: 'tool', tool: 'bash', since: ago(4 * 60_000) } })), t, NOW)).toBe('Running a command · 4 min');
    expect(taskLineWords(taskLineOf(task({ now: { kind: 'tool', tool: 'mcp__acme__deploy', since: ago(30_000) } })), t, NOW)).toBe('Running a step · Less than a minute');
    expect(taskLineWords(taskLineOf(task({ now: { kind: 'model', tool: '', since: ago(2 * 3_600_000) } })), t, NOW)).toBe('Preparing a reply · 2 hr');
    expect(taskLineOf(task({ now: undefined }))).toBeNull();
  });
  it('an idle or finished task says its last report; a stopping one says nothing more', () => {
    expect(taskLineWords(taskLineOf(task({ state: 'idle', lastReport: 'done' })), t, NOW)).toBe('Last report · done');
    expect(taskLineWords(taskLineOf(task({ state: 'closed', lastReport: 'done' })), t, NOW)).toBe('Last report · done');
    expect(taskLineOf(task({ state: 'stopping', lastReport: 'done' }))).toBeNull();
    expect(taskLineWords(null, t, NOW)).toBe('');
  });
  it('untrusted text is one line with secrets hidden', () => {
    const line = taskLineWords(taskLineOf(task({ state: 'idle', lastReport: 'line one\nline two' })), t, NOW);
    expect(line).not.toContain('\n');
    expect(taskTitle({ title: '' }, t)).toBe(strings['work.untitled']);
  });
  it('tool words: commands, reading and changing files, the web, else a step', () => {
    expect(stepWordOf('bash')).toBe('command');
    expect(stepWordOf('grep')).toBe('read');
    expect(stepWordOf('edit_file')).toBe('write');
    expect(stepWordOf('web_search')).toBe('web');
    expect(stepWordOf('toString')).toBe('other');
  });
});

describe('how long a step has run', () => {
  it('whole minutes, hours and days; under a minute in words', () => {
    expect(elapsedOf(ago(59_000), NOW)).toEqual({ unit: 'lessMinute' });
    expect(elapsedOf(ago(60_000), NOW)).toEqual({ unit: 'minutes', count: 1 });
    expect(elapsedOf(ago(59 * 60_000), NOW)).toEqual({ unit: 'minutes', count: 59 });
    expect(elapsedOf(ago(60 * 60_000), NOW)).toEqual({ unit: 'hours', count: 1 });
    expect(elapsedOf(ago(25 * 3_600_000), NOW)).toEqual({ unit: 'days', count: 1 });
  });
  it('a time that does not read, or lies ahead by more than a minute, says nothing; a little ahead is under a minute', () => {
    expect(elapsedOf('not a time', NOW)).toBeNull();
    expect(elapsedOf(ago(-120_000), NOW)).toBeNull();
    expect(elapsedOf(ago(-30_000), NOW)).toEqual({ unit: 'lessMinute' });
    expect(taskLineWords({ kind: 'step', word: 'read', since: 'bad' }, t, NOW)).toBe('Reading files');
  });
});

describe('a press that opens in place', () => {
  const press = (o: Partial<Parameters<typeof plainPress>[0]> = {}) => plainPress({ button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...o });
  it('only the main button with no key; a middle press or one with Ctrl, Cmd, Shift or Alt is left to the browser', () => {
    expect(press()).toBe(true);
    expect(press({ button: 1 })).toBe(false);
    expect(press({ ctrlKey: true })).toBe(false);
    expect(press({ metaKey: true })).toBe(false);
    expect(press({ shiftKey: true })).toBe(false);
    expect(press({ altKey: true })).toBe(false);
  });
});

describe('the tasks at work in the background', () => {
  const approval = { id: 'g1', kind: 'approval' as const, summary: 'bash: ./deploy.sh' };
  const question = { id: 'g2', kind: 'question' as const, summary: 'Which branch?' };
  const say = (tasks: Delegate[] | undefined, busy?: number) => {
    const w = backgroundWordsOf(tasks, busy);
    return w ? backgroundWords(w, t) : null;
  };
  it('counts working and waiting tasks once each; idle, stopping and finished ones count in neither', () => {
    const tasks = [
      task({ sessionId: 'a', state: 'waiting', asks: [approval, { ...approval, id: 'g3' }] }),
      task({ sessionId: 'b' }),
      task({ sessionId: 'c', state: 'idle' }),
      task({ sessionId: 'd', state: 'stopping' }),
      task({ sessionId: 'e', state: 'closed' }),
    ];
    expect(backgroundOf(tasks)).toEqual({ working: 1, waiting: 1, wait: 'approval' });
    expect(say(tasks)).toBe('1 task needs approval · 1 working');
  });
  it('says what the waiting ones wait on: approvals, answers, or both kinds as "waiting for you"', () => {
    expect(say([task({ state: 'working' }), task({ sessionId: 'b', state: 'working' }), task({ sessionId: 'c', state: 'working' })])).toBe('3 tasks working');
    expect(say([task({ state: 'waiting', asks: [question] }), task({ sessionId: 'b', state: 'waiting', asks: [question] })])).toBe('2 tasks need an answer');
    expect(say([task({ state: 'waiting', asks: [approval] }), task({ sessionId: 'b', state: 'waiting', asks: [question] })])).toBe('2 tasks waiting for you');
    // A waiting task with no requests listed (an older agent) is not claimed to need an approval.
    expect(say([task({ state: 'waiting' })])).toBe('1 task waiting for you');
  });
  it('nothing at work, or nothing known: no words (never a zero); the Bot\'s own count only while the list is unread', () => {
    expect(say([])).toBeNull();
    expect(say([task({ state: 'idle' })])).toBeNull();
    expect(say(undefined)).toBeNull();
    expect(say(undefined, 0)).toBeNull();
    expect(say(undefined, 2)).toBe('2 active tasks');
    // The list once read wins over the count (never both added).
    expect(say([task({ state: 'idle' })], 2)).toBeNull();
  });
  it('the panel order: an approval first, then other waiting (oldest wait first), working, stopping, idle; finished left out', () => {
    const tasks = [
      task({ sessionId: 'idle', state: 'idle' }),
      task({ sessionId: 'work' }),
      task({ sessionId: 'q-new', state: 'waiting', asks: [question], now: { kind: 'gate', tool: '', since: ago(60_000) } }),
      task({ sessionId: 'stop', state: 'stopping' }),
      task({ sessionId: 'q-old', state: 'waiting', asks: [question], now: { kind: 'gate', tool: '', since: ago(600_000) } }),
      task({ sessionId: 'gone', state: 'closed' }),
      task({ sessionId: 'appr', state: 'waiting', asks: [question, approval] }),
    ];
    expect(panelOrderOf(tasks).map((d) => d.sessionId)).toEqual(['appr', 'q-old', 'q-new', 'work', 'stop', 'idle']);
  });
  it('a list row says its tasks only while the Bot itself is idle, and only from the agent\'s count', () => {
    const row = { status: 'idle' as const, locked: false, tasksBusy: 2 };
    expect(rowActiveTasks(row)).toBe(2);
    expect(rowActiveTasks({ ...row, status: 'working' })).toBe(0);
    expect(rowActiveTasks({ ...row, status: 'waiting' })).toBe(0);
    expect(rowActiveTasks({ ...row, locked: true })).toBe(0);
    expect(rowActiveTasks({ status: 'idle', locked: false })).toBe(0);
  });
  it('the agent\'s working_delegates reads as a whole count or not at all', () => {
    expect(tasksBusyOf({ working_delegates: 2 })).toBe(2);
    expect(tasksBusyOf({ working_delegates: 0 })).toBe(0);
    expect(tasksBusyOf({})).toBeUndefined();
    expect(tasksBusyOf({ working_delegates: 1.5 })).toBeUndefined();
    expect(tasksBusyOf({ working_delegates: -1 })).toBeUndefined();
    expect(tasksBusyOf({ working_delegates: '2' })).toBeUndefined();
  });
});

describe('when the open conversation says the task\'s state (the view stops repeating the list\'s)', () => {
  type Snap = Parameters<typeof conversationSaysState>[0];
  const snap = (facts: Partial<Snap['facts']> = {}, extra: Partial<Snap> = {}): Snap =>
    ({ facts: { reach: 'ok', state: 'running', ...facts }, turnConfirmed: true, ...extra }) as Snap;
  it('read from its computer, its turn confirmed by the agent: yes', () => {
    expect(conversationSaysState(snap())).toBe(true);
    expect(conversationSaysState(snap({ state: 'idle' }))).toBe(true);
  });
  it('still loading, gone, out of reach or refused: no', () => {
    expect(conversationSaysState(snap({ state: 'loading' }))).toBe(false);
    expect(conversationSaysState(snap({ state: 'gone' }))).toBe(false);
    expect(conversationSaysState(snap({ reach: 'unreachable' }))).toBe(false);
    expect(conversationSaysState(snap({ reach: 'forbidden' }))).toBe(false);
  });
  it('this browser\'s saved copy, or catching up, reconnecting or lost: no', () => {
    expect(conversationSaysState(snap({}, { saved: { at: 1 } }))).toBe(false);
    for (const phase of ['catching_up', 'reconnecting', 'lost'] as const) expect(conversationSaysState(snap({}, { activity: { phase } as Snap['activity'] }))).toBe(false);
    expect(conversationSaysState(snap({}, { activity: { phase: 'working' } as Snap['activity'] }))).toBe(true);
  });
  it('turn facts from a stored record only (not confirmed by the agent): no', () => {
    expect(conversationSaysState(snap({ state: 'idle' }, { turnConfirmed: undefined }))).toBe(false);
    expect(conversationSaysState(snap({ state: 'running' }, { turnConfirmed: undefined }))).toBe(false);
  });
});
