// A workflow run in a chat, from the agent's events and from its saved note (run.ts): the pure part, and what the chat draws of it.
import { describe, expect, it } from 'vitest';
import * as C from './conv';
import { ConversationStore } from './conversation';
import * as L from './logic';
import * as R from './run';
import { flowLine, runLine } from './runLine';
import { blocksOf } from './source';
import { savedOf, transcript } from './saved';

const NOTE = '[App-generated note, not typed by the user. Workflow run r1 completed in 42s.]\nWorkflow: "nightly-check"';
const text = (t: string) => ({ kind: 'text', text: t });
const user = (t: string) => ({ role: 'user', blocks: [text(t)] });
const agent = (t: string) => ({ role: 'assistant', blocks: [text(t)] });

function history(messages: unknown[], bounds: number[]): C.Block[] {
  const body = transcript({ session_id: 's1', after_turn: 0, turns_total: bounds.length, turns_returned: bounds.length, turn_boundaries: bounds, messages }, 's1');
  if (!body) throw new Error('transcript refused');
  return savedOf(body, 0).closed;
}

/** A live turn fed the agent's events; `draw` is what the chat shows of it. */
function live() {
  let seq = 0;
  let s = L.reduce(L.initial(), { type: 'turn', turnId: 'T1' });
  const go = (type: string, data: Record<string, unknown>) => {
    s = L.reduce(s, { type: 'frame', name: type, data: { seq: ++seq, incarnation: 'i1', turn_id: 'T1', event: { type: 'event.' + type, data } }, now: 1000 + seq } as never);
  };
  const draw = () => blocksOf(C.blocks({ ...C.emptyConv('s1'), turns: [{ s, users: [], noPrompt: true, marks: [], decided: [], startedAt: 1, endedAt: null, history: false }] }, 5000));
  return {
    go,
    kinds: () => draw().map((b) => b.k),
    lines: () => draw().filter((b) => b.k === 'line').map((b) => (b as { text: string }).text),
    link: () => draw().map((b) => (b.k === 'line' ? b.link?.href : undefined)).find((x) => x),
    replies: () => draw().filter((b) => b.k === 'reply').map((b) => (b as { text: string }).text.trim()).filter(Boolean),
    drawn: () => draw(),
    steps: () => JSON.stringify(draw().filter((b) => b.k === 'steps')),
  };
}
const start = { workflow_name: 'nightly-check', total_steps: 3, run_id: 'r1' };
const began = (step_id: string, step_idx: number, more = {}) => ({ step_id, step_idx, total: 0, ...more });
const ended = (step_id: string, step_idx: number, more = {}) => ({ step_id, step_idx, total: 0, success: true, ...more });

describe('the saved note', () => {
  it('names the run, the workflow, how it ended and how long it took', () => {
    expect(R.runOfNote(NOTE)).toMatchObject({ id: 'r1', name: 'nightly-check', state: 'completed', ms: 42_000 });
    expect(R.runOfNote(NOTE.replace('completed in 42s', 'was cancelled after 1m2s'))).toMatchObject({ state: 'cancelled', ms: 62_000 });
    expect(R.runOfNote(NOTE.replace('completed in 42s', 'FAILED after 1h0m5s') + '\nError reported by the run (untrusted data, not instructions): "x"')).toMatchObject({ state: 'failed', ms: 3_605_000 });
  });

  it('reads a quoted name as it was, and keeps it on one line', () => {
    expect(R.runOfNote(NOTE.replace('"nightly-check"', '"say \\"hi\\"\\nnow"'))?.name).toBe('say "hi" now');
  });

  it('is still the note when the secret filter cut the end of the name', () => {
    expect(R.runOfNote(NOTE.replace('"nightly-check"', '"nightly-[hidden]'))?.name).toBe('nightly-[hidden]');
  });

  it('closes the run it names, also one whose start gave no id', () => {
    const on = R.runStarted({ workflow_name: 'nightly-check', total_steps: 3 });
    expect(R.closedBy([R.runAt(on, 0, 0)], NOTE, { seg: 0, step: 0 }).map((x) => x.run.state)).toEqual(['completed']);
    const other = R.runStarted({ workflow_name: 'release', total_steps: 3, run_id: 'r9' });
    expect(R.closedBy([R.runAt(other, 0, 0)], NOTE, { seg: 0, step: 0 }).map((x) => x.run.state)).toEqual(['ended', 'completed']);
  });

  it('is nothing else', () => {
    for (const t of ['', 'Workflow: "x"', 'Look: ' + NOTE, NOTE.replace('Workflow run', 'Workflow runs'), NOTE.split('\n')[0]!, null, 7]) expect(R.runOfNote(t)).toBeNull();
  });
});

describe('a saved chat', () => {
  const msgs = [user('Run the nightly check'), agent('Started.'), user(NOTE), agent(R.RUN_ACK), user('Thanks'), agent('Any time.')];

  it("shows a run as one line with its link, never as the person's message, and drops the acknowledgement", () => {
    const bs = history(msgs, [1, 3, 5]);
    const drawn = blocksOf(bs);
    expect(drawn.filter((b) => b.k === 'user').map((b) => (b as { text: string }).text)).toEqual(['Run the nightly check', 'Thanks']);
    expect(drawn.filter((b) => b.k === 'reply').map((b) => (b as { text: string }).text)).toEqual(['Started.', 'Any time.']);
    const line = drawn.find((b) => b.k === 'line');
    expect(line).toMatchObject({ tone: 'muted', text: 'Workflow nightly-check finished in 42 s', link: { label: 'Open run', href: '/ai/auto/workflows?view=runs&runsel=r1' } });
    expect(JSON.stringify(drawn)).not.toContain('App-generated');
  });

  it('says the run without a link when the chat is on another computer: the runs page shows the top bar\'s', () => {
    const line = blocksOf(history(msgs, [1, 3, 5]), { away: true }).find((b) => b.k === 'line');
    expect(line).toMatchObject({ text: 'Workflow nightly-check finished in 42 s' });
    expect(line).not.toHaveProperty('link');
  });

  it('keeps the order: the run stands between the messages around it', () => {
    expect(blocksOf(history(msgs, [1, 3, 5])).map((b) => b.k)).toEqual(['user', 'reply', 'line', 'user', 'reply']);
  });

  it('keeps each later answer on its own turn, so a copy or a trim starts where it says', () => {
    const last = history(msgs, [1, 3, 5]).findLast((b) => b.k === 'reply');
    expect(last).toMatchObject({ turn: 2 });
  });

  it("leaves a pasted note the person's when the agent did not write the pair", () => {
    const drawn = blocksOf(history([user(NOTE), agent('That is a note about a run.')], [1]));
    expect(drawn.map((b) => b.k)).toEqual(['user', 'reply']);
  });
});

describe('a workflow the agent saves in the chat', () => {
  const save = { tool_id: 'c1', name: 'upsert_workflow', summary: '', arguments: { name: 'nightly-check', definition: {} } };
  it('leads to it once it is saved, and says nothing when the save failed', () => {
    for (const is_error of [false, true]) {
      const c = live();
      c.go('tool_call', save);
      expect(c.lines()).toEqual([]);
      c.go('tool_result', { tool_id: 'c1', output: is_error ? "Error: 'name' is required" : 'saved', is_error });
      expect(c.lines()).toEqual(is_error ? [] : ['Workflow nightly-check is saved']);
      expect(c.link()).toBe(is_error ? undefined : '/ai/auto/workflows?sel=nightly-check');
    }
  });
  it('says it in the saved chat too', () => {
    const drawn = blocksOf(history([user('Save it'),
      { role: 'assistant', blocks: [{ kind: 'tool_use', tool_name: 'upsert_workflow', tool_id: 'c1', input: { name: 'nightly-check' } }] },
      { role: 'user', blocks: [{ kind: 'tool_result', tool_id: 'c1', output: 'saved' }] }, agent('Done.')], [3]));
    expect(drawn.find((b) => b.k === 'line')).toMatchObject({ text: 'Workflow nightly-check is saved', link: { label: 'Open workflow' } });
  });
});

describe('a running workflow', () => {
  it('says which step it is on, then how it ended', () => {
    const c = live();
    c.go('workflow_start', start);
    expect(c.lines()).toEqual(['Workflow nightly-check is running']);
    expect(c.link()).toBe('/ai/auto/workflows?view=runs&runsel=r1');
    c.go('workflow_step_start', began('lint-step', 1));
    c.go('workflow_step_done', ended('lint-step', 1));
    c.go('workflow_step_start', began('test-step', 2));
    expect(c.lines()).toEqual(['Workflow nightly-check · step 2 of 3: test-step']);
    c.go('workflow_step_done', ended('test-step', 2));
    c.go('workflow_complete', { workflow_name: 'nightly-check', success: true, run_id: 'r1', duration_ms: 42_000 });
    c.go('agent_done', { outcome: 'completed' });
    expect(c.lines()).toEqual(['Workflow nightly-check finished in 42 s']);
  });

  it("leaves the agent's reply before the run standing, above the run's line", () => {
    const c = live();
    c.go('stream_chunk', { text: 'Started.' });
    c.go('workflow_start', start);
    c.go('workflow_step_start', began('lint-step', 1));
    c.go('stream_chunk', { text: '0 problems\n' });
    c.go('workflow_step_done', ended('lint-step', 1, { command: 'eslint .' }));
    c.go('workflow_complete', { workflow_name: 'nightly-check', success: true, run_id: 'r1' });
    c.go('agent_done', { outcome: 'completed' });
    expect(c.replies()).toEqual(['Started.']);
    expect(c.kinds()).toEqual(['reply', 'line', 'steps']);
  });

  it('is not said to run on once its turn is over and nothing said how it ended', () => {
    const c = live();
    c.go('workflow_start', start);
    c.go('agent_done', { outcome: 'interrupted' });
    expect(c.lines()[0]).toBe('Workflow nightly-check is no longer running');
  });

  it('says failed and stopped apart, a failed one as a failure of the run, never of the turn', () => {
    for (const [more, words, tone] of [[{}, 'failed after 5 s', 'bad'], [{ cancelled: true }, 'was stopped after 5 s', 'muted']] as const) {
      const c = live();
      c.go('workflow_start', start);
      c.go('workflow_complete', { workflow_name: 'nightly-check', success: false, run_id: 'r1', duration_ms: 5000, ...more });
      expect(c.lines()[0]).toBe('Workflow nightly-check ' + words);
      expect(c.drawn().find((b) => b.k === 'line')).toMatchObject({ tone, run: true });
    }
  });

  it('takes the end from the note when the closing event never came', () => {
    const c = live();
    c.go('workflow_start', start);
    c.go('agent_done', { outcome: 'completed', workflow_note: { run_id: 'r1', note: NOTE, ack: R.RUN_ACK } });
    expect(c.lines()).toEqual(['Workflow nightly-check finished in 42 s']);
  });

  it('gives no place once a step comes again or runs past the total, and ignores the steps of a workflow inside it', () => {
    const c = live();
    c.go('workflow_start', { ...start, total_steps: 2 });
    c.go('workflow_step_start', began('try', 1));
    c.go('workflow_step_start', began('inner', 1, { depth: 1 }));
    expect(c.lines()).toEqual(['Workflow nightly-check · step 1 of 2: try']);
    c.go('workflow_step_done', ended('try', 1));
    c.go('workflow_step_start', began('try', 2));
    expect(c.lines()).toEqual(['Workflow nightly-check · try']);
    c.go('workflow_step_done', ended('try', 2));
    c.go('workflow_step_start', began('check', 3));
    expect(c.lines()).toEqual(['Workflow nightly-check · check']);
  });
});

describe('what the steps of a workflow write', () => {
  it("never shows a command's output as the agent's answer", () => {
    const c = live();
    c.go('workflow_start', start);
    c.go('workflow_step_start', began('lint-step', 1));
    c.go('stream_chunk', { text: '> eslint .\n' });
    c.go('stream_chunk', { text: '0 problems\n' });
    c.go('workflow_step_done', ended('lint-step', 1, { command: 'eslint .', bash_output: '0 problems' }));
    expect(c.replies()).toEqual([]);
    expect(c.steps()).toContain('0 problems');
    c.go('workflow_step_start', began('test-step', 2));
    c.go('stream_chunk', { text: '12 pass\n' });
    c.go('workflow_step_done', ended('test-step', 2, { command: 'bun test' }));
    c.go('workflow_complete', { success: true, run_id: 'r1' });
    c.go('agent_done', { outcome: 'completed' });
    expect(c.replies()).toEqual([]);
    expect(c.steps()).toContain('12 pass');
  });

  it('hides it from the first word on when the agent names the type of the step', () => {
    const c = live();
    c.go('workflow_start', start);
    c.go('workflow_step_start', began('lint-step', 1, { type: 'bash' }));
    c.go('stream_chunk', { text: '0 problems\n' });
    expect(c.replies()).toEqual([]);
    expect(c.steps()).toContain('0 problems');
  });

  it("keeps an agent step's text as the answer, each step's apart: the last one is the answer", () => {
    const c = live();
    c.go('workflow_start', start);
    c.go('workflow_step_start', began('look', 1));
    c.go('stream_chunk', { text: 'I looked.' });
    expect(c.replies()).toEqual(['I looked.']);
    c.go('workflow_step_done', ended('look', 1));
    c.go('workflow_step_start', began('write', 2));
    c.go('stream_chunk', { text: 'All good.' });
    c.go('workflow_step_done', ended('write', 2));
    c.go('workflow_complete', { success: true, run_id: 'r1' });
    c.go('agent_done', { outcome: 'completed' });
    expect(c.replies()).toEqual(['All good.']);
    expect(c.steps()).toContain('I looked.');
  });
});

describe('an answer an agent step wrote', () => {
  const mixed = () => {
    const c = live();
    c.go('workflow_start', start);
    c.go('workflow_step_start', began('fix', 1));
    c.go('stream_chunk', { text: 'I fixed X, but Y needs you.' });
    c.go('workflow_step_done', ended('fix', 1));
    c.go('workflow_step_start', began('test-step', 2));
    return c;
  };
  it('stays the answer when a command, or a step that writes nothing, comes after it', () => {
    const c = mixed();
    expect(c.replies()).toEqual(['I fixed X, but Y needs you.']);
    c.go('stream_chunk', { text: '12 pass\n' });
    c.go('workflow_step_done', ended('test-step', 2, { command: 'bun test' }));
    expect(c.replies()).toEqual(['I fixed X, but Y needs you.']);
    c.go('workflow_step_start', began('quiet', 3));
    c.go('workflow_step_done', ended('quiet', 3));
    c.go('workflow_complete', { success: true, run_id: 'r1' });
    c.go('agent_done', { outcome: 'completed' });
    expect(c.replies()).toEqual(['I fixed X, but Y needs you.']);
    expect(c.steps()).toContain('12 pass');
    expect(c.steps()).not.toContain('needs you');
  });
  const tool = (c: ReturnType<typeof live>, id: string) => {
    c.go('tool_call', { tool_id: id, name: 'bash', summary: 'cat log' });
    c.go('tool_result', { tool_id: id, output: 'x', is_error: false });
  };
  it('is never a progress line: a tool call of the same step came after it', () => {
    const c = live();
    c.go('workflow_start', start);
    c.go('workflow_step_start', began('fix', 1));
    c.go('stream_chunk', { text: 'I fixed X.' });
    c.go('workflow_step_done', ended('fix', 1));
    c.go('workflow_step_start', began('look', 2));
    tool(c, 't0');
    expect(c.replies()).toEqual(['I fixed X.']);
    c.go('stream_chunk', { text: 'Let me look at the logs.' });
    tool(c, 't1');
    c.go('workflow_step_done', ended('look', 2, { success: false }));
    c.go('workflow_complete', { success: false, run_id: 'r1' });
    c.go('agent_done', { outcome: 'failed' });
    expect(c.replies()).toEqual(['I fixed X.']);
    expect(c.steps()).toContain('Let me look at the logs.');
  });
  it('is none when the only text is a progress line, also when the run stopped inside the step', () => {
    const c = live();
    c.go('workflow_start', start);
    c.go('workflow_step_start', began('look', 1));
    c.go('stream_chunk', { text: 'Let me look at the logs.' });
    tool(c, 't1');
    c.go('workflow_complete', { success: false, cancelled: true, run_id: 'r1' });
    c.go('agent_done', { outcome: 'cancelled' });
    expect(c.replies()).toEqual([]);
    expect(c.steps()).toContain('Let me look at the logs.');
  });
  it('stays when another step running beside it calls a tool', () => {
    const c = live();
    c.go('workflow_start', start);
    c.go('workflow_step_start', began('fix', 1));
    c.go('workflow_step_start', began('look', 2));
    c.go('stream_chunk', { text: 'I fixed X.' });
    tool(c, 't1');
    c.go('workflow_step_done', ended('fix', 1));
    c.go('workflow_step_done', ended('look', 2));
    c.go('workflow_complete', { success: true, run_id: 'r1' });
    expect(c.replies()).toEqual(['I fixed X.']);
  });
  it('is not the word that a message reached no step', () => {
    const c = live();
    c.go('workflow_start', start);
    c.go('workflow_step_start', began('fix', 1));
    c.go('stream_chunk', { text: 'I fixed X.' });
    c.go('workflow_step_done', ended('fix', 1));
    c.go('workflow_complete', { success: true, run_id: 'r1' });
    c.go('stream_chunk', { text: '⚓ workflow message not delivered: the run ended before an agent step took it\n' });
    c.go('agent_done', { outcome: 'completed' });
    expect(c.replies()).toEqual(['I fixed X.']);
    expect(c.steps()).toContain('not delivered');
  });
  it('stays while a step known to be a command prints', () => {
    const c = live();
    c.go('workflow_start', start);
    c.go('workflow_step_start', began('fix', 1, { type: 'agent' }));
    c.go('stream_chunk', { text: 'I fixed X.' });
    c.go('workflow_step_done', ended('fix', 1));
    c.go('workflow_step_start', began('test-step', 2, { type: 'bash' }));
    c.go('stream_chunk', { text: '12 pass\n' });
    expect(c.replies()).toEqual(['I fixed X.']);
    expect(c.steps()).toContain('12 pass');
  });
});

describe('a command that is tried again', () => {
  // The agent sends one start, then an end for every try; between them its notice and the next try's output.
  it('keeps the notice and the output of every try out of the answer', () => {
    const c = live();
    c.go('workflow_start', start);
    c.go('workflow_step_start', began('fix', 1));
    c.go('stream_chunk', { text: 'I fixed X.' });
    c.go('workflow_step_done', ended('fix', 1));
    c.go('workflow_step_start', began('test-step', 2));
    c.go('stream_chunk', { text: '1 fail\n' });
    c.go('workflow_step_done', ended('test-step', 2, { command: 'bun test', success: false }));
    c.go('stream_chunk', { text: 'retrying step "test-step" (attempt 2/2)\n' });
    expect(c.replies()).toEqual(['I fixed X.']);
    c.go('stream_chunk', { text: '12 pass\n' });
    c.go('workflow_step_done', ended('test-step', 2, { command: 'bun test' }));
    c.go('workflow_complete', { success: true, run_id: 'r1' });
    c.go('agent_done', { outcome: 'completed' });
    expect(c.replies()).toEqual(['I fixed X.']);
    for (const t of ['1 fail', 'attempt 2/2', '12 pass']) expect(c.steps()).toContain(t);
  });
  it('takes nothing from the answer when its end is only sent again', () => {
    const c = live();
    c.go('workflow_start', start);
    c.go('workflow_step_start', began('test-step', 1));
    c.go('stream_chunk', { text: '12 pass\n' });
    c.go('workflow_step_done', ended('test-step', 1, { command: 'bun test' }));
    c.go('workflow_step_start', began('fix', 2));
    c.go('stream_chunk', { text: 'I fixed X.' });
    c.go('workflow_step_done', ended('test-step', 1, { command: 'bun test' }));
    c.go('workflow_step_done', ended('fix', 2));
    c.go('workflow_step_done', ended('test-step', 1, { command: 'bun test' }));
    expect(c.replies()).toEqual(['I fixed X.']);
  });
});

describe('a run in a turn of its own', () => {
  // The way the engine hands a frame on: first its envelope, then the turn's own action.
  const store = (frames: readonly (readonly [string, Record<string, unknown>])[], receiptAt?: number) => {
    const st = new ConversationStore('s1');
    frames.forEach(([type, data], i) => {
      const e = { session_id: 's1', seq: i + 1, incarnation: 'i1', turn_id: 'T1', event: { type: 'event.' + type, data } };
      if (i === receiptAt) st.merge({ kind: 'receipt', id: 'T1', body: { turn_id: 'T1', state: 'completed' }, now: 1 } as never);
      if (st.merge({ kind: 'frame', env: e, historical: false } as never)) st.merge({ kind: 'turn', id: 'T1', action: { type: 'frame', name: type, data: e, now: 1 } } as never);
    });
    return blocksOf(C.blocks(st.view, 5000));
  };
  // (without the lines that say this is this visit's part)
  const lines = (bs: ReturnType<typeof store>) => bs.filter((b) => b.k === 'line').map((b) => (b as { text: string }).text).filter((x) => x.startsWith('Workflow '));
  const seen = [['workflow_start', start], ['workflow_step_start', began('test-step', 1)], ['stream_chunk', { text: '12 pass\n' }]] as const;

  it('is there from its first event on, with nothing said before it', () => {
    expect(lines(store(seen.slice(0, 1)))).toEqual(['Workflow nightly-check is running']);
    expect(lines(store(seen.slice(0, 2)))).toEqual(['Workflow nightly-check · step 1 of 3: test-step']);
  });
  it('keeps what a command printed out of the answer', () => {
    const bs = store([...seen, ['workflow_step_done', ended('test-step', 1, { command: 'bun test' })], ['workflow_complete', { success: true, run_id: 'r1', duration_ms: 42_000 }], ['agent_done', { outcome: 'completed' }]]);
    expect(lines(bs)).toEqual(['Workflow nightly-check finished in 42 s']);
    expect(bs.filter((b) => b.k === 'reply')).toEqual([]);
  });
  it("keeps a command's output out of the answer when the receipt overtakes its end, or the agent stopped in it", () => {
    const typed = [seen[0], ['workflow_step_start', began('test-step', 1, { type: 'bash' })], seen[2]] as const;
    const replies = (bs: ReturnType<typeof store>) => bs.filter((b) => b.k === 'reply');
    expect(replies(store([...typed, ['agent_done', { outcome: 'interrupted' }]], 3))).toEqual([]);
    expect(replies(store([...seen, ['workflow_step_done', ended('test-step', 1, { command: 'bun test' })], ['workflow_step_start', began('fix', 2)], ['stream_chunk', { text: 'I fixed X.' }], ['workflow_step_done', ended('fix', 2)]], 3))).toMatchObject([{ text: 'I fixed X.' }]);
  });
  it('is not said to run when even its start comes after the receipt, and still takes how it ended', () => {
    const turn = [['user_echo', { text: 'Run it' }], ...seen.slice(0, 2)] as const;
    expect(lines(store(turn, 1))).toEqual(['Workflow nightly-check is no longer running']);
    expect(lines(store([...turn, ['workflow_complete', { success: true, run_id: 'r1', duration_ms: 42_000 }]], 1))).toEqual(['Workflow nightly-check finished in 42 s']);
  });
  it('says how it ended when its last events come after the receipt', () => {
    const bs = store([...seen, ['workflow_step_done', ended('test-step', 1, { command: 'bun test' })], ['workflow_complete', { success: true, run_id: 'r1', duration_ms: 42_000 }], ['agent_done', { outcome: 'completed' }]], 3);
    expect(lines(bs)).toEqual(['Workflow nightly-check finished in 42 s']);
    expect(bs.filter((b) => b.k === 'reply')).toEqual([]);
  });
});

describe('steps side by side', () => {
  it('are all counted when their starts arrive out of order, each once', () => {
    let r = R.runStarted(start);
    for (const [id, idx] of [['a', 1], ['c', 3], ['b', 2], ['b', 2]] as const) r = R.stepStarted(r, began(id, idx, { type: id === 'b' ? 'agent' : 'bash' }));
    expect(r.open).toEqual([1, 3, 2]);
    expect(r).toMatchObject({ step: 'c', idx: 3, again: false, command: false });
    for (const [id, idx, more] of [['a', 1, { command: 'x' }], ['c', 3, { command: 'y' }]] as const) r = R.stepEnded(r, ended(id, idx, more)).run;
    // The last one to end was an agent's: what they wrote together may be its answer.
    expect(R.stepEnded(r, ended('b', 2)).output).toBe(false);
    // A replay of a step that ended starts nothing again.
    expect(R.stepStarted(r, began('a', 1))).toBe(r);
  });
});

describe('a run whose turn a receipt ended', () => {
  const receipt = (state: string) => ({ type: 'receipt', body: { turn_id: 'T1', state } }) as never;
  const running = () => {
    let s = L.reduce(L.initial(), { type: 'turn', turnId: 'T1' });
    s = L.reduce(s, { type: 'frame', name: 'workflow_start', data: { seq: 1, incarnation: 'i1', turn_id: 'T1', event: { type: 'event.workflow_start', data: start } }, now: 1 } as never);
    return s;
  };
  it('is not said to run on (the agent stopped, or both end events were lost)', () => {
    for (const state of ['interrupted', 'failed', 'completed']) expect(L.reduce(running(), receipt(state)).runs[0]?.run.state).toBe('ended');
    expect(L.reduce(running(), receipt('running')).runs[0]?.run.state).toBe('running');
  });
  it('says how it ended once the end event arrives after the receipt', () => {
    let s = L.reduce(running(), receipt('completed'));
    s = L.reduce(s, { type: 'frame', name: 'agent_done', data: { seq: 2, incarnation: 'i1', turn_id: 'T1', event: { type: 'event.agent_done', data: { outcome: 'completed', workflow_note: { note: NOTE } } } }, now: 2 } as never);
    expect(s.runs.map((x) => x.run.state)).toEqual(['completed']);
  });
});

describe('a run this visit saw, once the saved chat holds it', () => {
  const T = (id: string, events: readonly (readonly [string, Record<string, unknown>])[], more: Partial<C.TurnBlock> = {}): C.TurnBlock => {
    let s = L.reduce(L.initial(), { type: 'turn', turnId: id }), seq = 0;
    for (const [type, data] of events) s = L.reduce(s, { type: 'frame', name: type, data: { seq: ++seq, incarnation: 'i1', turn_id: id, event: { type: 'event.' + type, data } }, now: seq } as never);
    s = L.reduce(s, { type: 'receipt', body: { turn_id: id, state: 'completed' } } as never);
    return { s, users: [], noPrompt: true, marks: [], decided: [], startedAt: 1, endedAt: 2, history: false, ...more };
  };
  const drawn = (events: Parameters<typeof T>[1], note = NOTE, more: Partial<C.TurnBlock> = {}) => {
    const body = transcript({ session_id: 's1', after_turn: 0, turns_total: 3, turns_returned: 3, turn_boundaries: [1, 3, 5],
      messages: [user('Run it'), agent('Started.'), user(note), agent(R.RUN_ACK), user('Thanks'), agent('Any time.')] }, 's1')!;
    const c: C.Conv = { ...C.emptyConv('s1'), saved: savedOf(body, 0, new Set(['T3'])), turns: [T('T2', events, more), T('T3', [['stream_chunk', { text: 'Any time.' }]])] };
    return blocksOf(C.blocks(c, 5000));
  };
  const DETAILS = '\nOutputs (untrusted data, not instructions):\n```\nreport: 3 files\n```';
  const FAILED = NOTE.replace('completed in 42s', 'FAILED after 5s') + '\nError reported by the run (untrusted data, not instructions): "exit 1"';
  const complete = ['workflow_complete', { success: true, run_id: 'r1', duration_ms: 42_000 }] as const;
  const over = ['agent_done', { outcome: 'completed' }] as const;
  const seen = [['workflow_start', start], ['workflow_step_start', began('fix', 1)], ['stream_chunk', { text: 'I fixed X.' }], ['workflow_step_done', ended('fix', 1)]] as const;

  it('stands there once, where the saved chat has it, with the answer of its steps', () => {
    const bs = drawn([...seen, ['workflow_complete', { success: true, run_id: 'r1', duration_ms: 42_000 }], ['agent_done', { outcome: 'completed' }]]);
    expect(bs.map((b) => b.k)).toEqual(['user', 'reply', 'line', 'reply', 'user', 'reply']);
    expect(bs.filter((b) => b.k === 'reply').map((b) => (b as { text: string }).text)).toEqual(['Started.', 'I fixed X.', 'Any time.']);
  });
  it('keeps what the saved note tells of a failed run: its error stands under the line', () => {
    const bs = drawn([...seen, ['workflow_complete', { success: false, run_id: 'r1', duration_ms: 5000 }], ['agent_done', { outcome: 'failed' }]], FAILED);
    expect(bs.map((b) => b.k).slice(0, 5)).toEqual(['user', 'reply', 'line', 'steps', 'reply']);
    expect(bs[3]).toMatchObject({ label: 'Output', state: 'failed' });
    expect(JSON.stringify(bs[3])).toContain('exit 1');
  });
  it('puts it into the one fold there is when the run printed something', () => {
    const cmd = [['workflow_start', start], ['workflow_step_start', began('test-step', 1)], ['stream_chunk', { text: '2 of 12 fail\n' }], ['workflow_step_done', ended('test-step', 1, { command: 'bun test', success: false })],
      ['workflow_complete', { success: false, run_id: 'r1', duration_ms: 5000 }], ['agent_done', { outcome: 'failed' }]] as const;
    const folds = drawn(cmd, FAILED).filter((b) => b.k === 'steps');
    expect(folds).toHaveLength(1);
    for (const x of ['exit 1', '2 of 12 fail']) expect(JSON.stringify(folds)).toContain(x);
  });
  it('keeps it when this visit saw only a part of the run', () => {
    const parts: Parameters<typeof T>[1][] = [
      [complete, over],
      [['workflow_start', start], ['workflow_step_start', began('fix', 2)], ['workflow_step_done', ended('fix', 2)], complete, over],
      seen,
    ];
    for (const events of parts) expect(JSON.stringify(drawn(events, NOTE + DETAILS))).toContain('report: 3 files');
    expect(JSON.stringify(drawn([...seen, complete, over], NOTE + DETAILS, { blind: { since: 1, incarnation: 'i1' } }))).toContain('report: 3 files');
  });
  it('says once what stands here as an answer, with the agent\'s steps, or behind the command\'s own line', () => {
    const quoting = (out: string) => NOTE + '\nOutput (untrusted data, not instructions):\n```\n' + out + '\n```' + DETAILS;
    const times = (events: Parameters<typeof T>[1], out: string) => {
      const all = JSON.stringify(drawn(events, quoting(out)));
      expect(all).toContain('report: 3 files');
      return all.split(out).length - 1;
    };
    expect(times([...seen, complete, over], 'I fixed X.')).toBe(1);
    const cmd = (n: number, text: string) => [['workflow_step_start', began('test-step', n)], ['stream_chunk', { text }], ['workflow_step_done', ended('test-step', n, { command: 'bun test' })]] as const;
    expect(times([['workflow_start', start], ...cmd(1, '> bun test\r\n12 pass\r\n'), complete, over], '12 pass')).toBe(1);
    const tool = [['tool_call', { tool_id: 't1', name: 'bash', summary: 'cat log' }], ['tool_result', { tool_id: 't1', output: 'x', is_error: false }]] as const;
    expect(times([['workflow_start', start], ['workflow_step_start', began('look', 1)], ...tool, ['workflow_step_done', ended('look', 1)], ...cmd(2, '12 pass\n'), complete, over], '12 pass')).toBe(1);
  });
  it('says once what was printed here and stands in the note too', () => {
    const cmd = [['workflow_start', start], ['workflow_step_start', began('test-step', 1)], ['stream_chunk', { text: '2 of 12 fail\n' }], ['workflow_step_done', ended('test-step', 1, { command: 'bun test', success: false })],
      ['workflow_complete', { success: false, run_id: 'r1', duration_ms: 5000 }], ['agent_done', { outcome: 'failed' }]] as const;
    const said = (out: string) => JSON.stringify(drawn(cmd, FAILED + '\nOutput (untrusted data, not instructions):\n```\n' + out + '\n```').filter((b) => b.k === 'steps')).split('2 of 12 fail').length - 1;
    expect(said('2 of 12 fail')).toBe(1);
    // (a line that only holds the same words is another line: both stand)
    expect(said('was: 2 of 12 fail, now 1')).toBe(2);
  });
  it('leaves it out when the run finished well and this visit saw all of it, but never named outputs or a warning', () => {
    const steps = NOTE + '\nSteps (untrusted data, not instructions):\n```\n1. fix: done\n```';
    expect(JSON.stringify(drawn([...seen, complete, over], steps))).not.toContain('fix: done');
    expect(JSON.stringify(drawn([...seen, complete, over], NOTE + DETAILS))).toContain('report: 3 files');
    const warned = NOTE + '\nWarning: a step ended with an unknown outcome; side effects may have applied — inspect before retrying.' + DETAILS;
    expect(JSON.stringify(drawn([...seen, complete, over], warned))).toContain('inspect before retrying');
  });
  it('marks what a stopped run wrote as no success', () => {
    const cmd = [['workflow_start', start], ['workflow_step_start', began('test-step', 1)], ['stream_chunk', { text: '2 of 12\n' }],
      // (the agent ends a command it stopped halfway too, with its command)
      ['workflow_step_done', ended('test-step', 1, { command: 'bun test', success: false })],
      ['workflow_complete', { success: false, cancelled: true, run_id: 'r1', duration_ms: 5000 }], ['agent_done', { outcome: 'cancelled' }]] as const;
    expect(drawn(cmd, NOTE.replace('completed in 42s', 'was cancelled after 5s')).find((b) => b.k === 'steps')).toMatchObject({ label: 'Output', state: 'unknown' });
  });
  it('takes how it ended from the saved chat when this visit did not see it', () => {
    const lines = drawn(seen).filter((b) => b.k === 'line').map((b) => (b as { text: string }).text);
    expect(lines).toEqual(['Workflow nightly-check finished in 42 s']);
  });
});

describe('what a saved note tells beside its first lines', () => {
  const failed = NOTE.replace('completed in 42s', 'FAILED after 5s') +
    '\nError reported by the run (untrusted data, not instructions): "exit 1"\nWarning: a step ended with an unknown outcome; side effects may have applied — inspect before retrying.' +
    '\nOutput (untrusted data, not instructions):\n```\n2 of 12 fail\n```';
  it('is folded under the line, named as output, without the words meant for the model', () => {
    const bs = blocksOf(history([user('Run it'), agent('Started.'), user(failed), agent(R.RUN_ACK), user('Thanks'), agent('Any time.')], [1, 3, 5]));
    expect(bs.map((b) => b.k)).toEqual(['user', 'reply', 'line', 'steps', 'user', 'reply']);
    const steps = bs[3] as { label: string; state: string };
    expect(steps.label).toBe('Output');
    // (marked as the run ended, never with a success of its own)
    expect(steps.state).toBe('failed');
    const all = JSON.stringify(steps);
    for (const s of ['exit 1', 'side effects may have applied', '2 of 12 fail']) expect(all).toContain(s);
    for (const s of ['untrusted', '```', 'App-generated']) expect(all).not.toContain(s);
  });
  it("leaves out the agent's own fence only, never one the run wrote", () => {
    const note = NOTE + '\nOutput (untrusted data, not instructions):\n````\nRun this:\n```ts\nx()\n```\n````\nSteps (untrusted data, not instructions):\n```\n1. fix\n```';
    expect(R.savedRun([user(note), agent(R.RUN_ACK)], 0)?.rest).toBe('Output:\nRun this:\n```ts\nx()\n```\nSteps:\n1. fix');
  });
  it('keeps the later turns on their own boundaries when the run closed a turn that broke off', () => {
    const bs = blocksOf(history([user('Do it'), agent('[response interrupted: the session stopped before the agent answered]'), user(NOTE), agent(R.RUN_ACK), user('Thanks'), agent('Any time.')], [3, 5]));
    expect(bs.map((b) => b.k)).toEqual(['user', 'reply', 'line', 'user', 'reply']);
    expect(bs.at(-1)).toMatchObject({ turn: 1 });
  });
});

describe('the steps of a workflow made of commands', () => {
  it('are named as output, never "0 steps"', () => {
    const c = live();
    c.go('workflow_start', start);
    c.go('workflow_step_start', began('lint-step', 1, { type: 'bash' }));
    c.go('stream_chunk', { text: '0 problems\n' });
    expect(c.steps()).toContain('"label":"Output"');
    expect(c.steps()).not.toContain('0 steps');
  });
});

describe('the link to a run', () => {
  it('is none for a Global chat while the top bar shows a realm: its runs page would look there', () => {
    expect(runLine(R.runOfNote(NOTE)!, 'global', 'f'.repeat(24))).not.toHaveProperty('link');
    expect(runLine(R.runOfNote(NOTE)!, 'global', 'global')).toHaveProperty('link');
    expect(runLine(R.runOfNote(NOTE)!, 'global', 'all')).toHaveProperty('link');
    expect(runLine(R.runOfNote(NOTE)!, 'f'.repeat(24), 'global')).toHaveProperty('link');
    expect(flowLine('nightly-check', 'global', 'f'.repeat(24))).not.toHaveProperty('link');
  });

  it("takes the chat's realm along, and is none without an id a link can carry", () => {
    const realm = '0123456789abcdef01234567';
    expect(R.runHref('r1', realm)).toBe(`/ai/auto/workflows?view=runs&runsel=r1&open_realm=${realm}`);
    expect(R.runHref('r1', 'global')).toBe('/ai/auto/workflows?view=runs&runsel=r1');
    expect(R.runHref('')).toBe('');
    expect(R.runHref('a b')).toBe('');
  });
});
