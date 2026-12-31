// A reviewed turn shows one answer. Live: while the turn's own review runs, the reply is marked under review (it may be replaced);
// once a correction went to the agent, the answer before it goes with the steps and only the answer after it is the reply, with a
// line that says so (only once the review is over: while it corrects, the reply is still marked under review). From history: a user
// message the review machinery wrote (provenance auto_review / turn_check) is never drawn as the person's, never shows its text, and
// never splits the turn into two answers; one that starts a turn (a requested review's findings sent to fix) says what started it.
import { describe, expect, it } from 'vitest';
import * as C from './conv';
import * as L from './logic';
import { agent } from '@core';
import { provenTurns, savedOf, transcript, turnIds } from './saved';

const zero = { open: 0, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 };
const text = (t: string) => ({ kind: 'text', text: t });
const tool = (id: string) => ({ kind: 'tool_use', tool_id: id, tool_name: 'bash', input: { command: 'make' } });
const result = (id: string) => ({ kind: 'tool_result', tool_id: id, is_error: false, output: 'ok' });
const FINDINGS = 'REVIEW FINDINGS: the build still fails';

function history(messages: unknown[], bounds: number[]) {
  const body = transcript({ session_id: 's1', after_turn: 0, turns_total: bounds.length, turns_returned: bounds.length, turn_boundaries: bounds, messages }, 's1');
  if (!body) throw new Error('transcript refused');
  return savedOf(body, 0).closed;
}
const shown = (bs: C.Block[]) => JSON.stringify(bs);

describe('a reviewed turn from history', () => {
  const corrected = [
    { role: 'user', blocks: [text('Fix the build')] },
    { role: 'assistant', blocks: [tool('t1')] },
    { role: 'user', blocks: [result('t1')] },
    { role: 'assistant', blocks: [text('FIRST ANSWER: fixed.')] },
    { role: 'user', provenance: 'auto_review', blocks: [text(FINDINGS)] },
    { role: 'assistant', blocks: [tool('t2')] },
    { role: 'user', blocks: [result('t2')] },
    { role: 'assistant', blocks: [text('SECOND ANSWER: fixed for real.')] },
  ];

  it("draws the person's message once, the later answer as the reply, the first with the steps, and never the findings", () => {
    const bs = history(corrected, [7]);
    expect(bs.filter((b) => b.k === 'user')).toHaveLength(1);
    const replies = bs.filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply');
    expect(replies.map((r) => r.text)).toEqual(['SECOND ANSWER: fixed for real.']);
    const notes = bs.flatMap((b) => (b.k === 'trail' ? b.rows : [])).filter((r) => r.k === 'note').map((r) => (r as C.NoteRow).text);
    expect(notes).toContain('FIRST ANSWER: fixed.');
    expect(bs.some((b) => b.k === 'notice' && b.label === 'ask.reviewCorrected')).toBe(true);
    expect(shown(bs)).not.toContain('REVIEW FINDINGS');
  });

  it('an end-of-turn check, and a word this Hub does not know, are not the person\'s either', () => {
    for (const provenance of ['turn_check', 'some_new_writer']) {
      const bs = history(corrected.map((m) => ('provenance' in m ? { ...m, provenance } : m)), [7]);
      expect(bs.filter((b) => b.k === 'user')).toHaveLength(1);
      expect(shown(bs)).not.toContain('REVIEW FINDINGS');
    }
  });

  it('a turn the findings of a requested review started says so, with no message of the person\'s', () => {
    const bs = history([
      { role: 'user', blocks: [text('Fix the build')] },
      { role: 'assistant', blocks: [text('Done.')] },
      { role: 'user', provenance: 'auto_review', blocks: [text(FINDINGS)] },
      { role: 'assistant', blocks: [text('Fixed what the review found.')] },
    ], [1, 3]);
    expect(bs.filter((b) => b.k === 'user')).toHaveLength(1);
    expect(bs.some((b) => b.k === 'notice' && b.label === 'ask.reviewFix')).toBe(true);
    expect(bs.filter((b) => b.k === 'reply').map((b) => (b as { text: string }).text)).toEqual(['Done.', 'Fixed what the review found.']);
    expect(shown(bs)).not.toContain('REVIEW FINDINGS');
  });

  const NOTE = '[The agent restarted before it finished its reply. Answer the message above.]';
  const ASKED = NOTE + '\nBefore the restart you asked the user: Which folder?\nThe user has answered: old-photos';
  const afterRestart = (note: string) => [
    { role: 'user', blocks: [text('Delete the old photos')] },
    { role: 'assistant', blocks: [text('I need your approval.')] },
    { role: 'user', blocks: [text(note)] },
    { role: 'assistant', blocks: [text('Deleted.')] },
  ];
  it('the agent\'s own line after a restart is one quiet line, never the person\'s message and never its raw text', () => {
    // after a closed turn, and inside one the record never closed
    for (const bounds of [[1, 3], [3]]) {
      const bs = history(afterRestart(NOTE), bounds);
      expect(bs.filter((b) => b.k === 'user')).toHaveLength(1);
      expect(bs.filter((b) => b.k === 'notice').map((b) => (b as { label: string }).label)).toEqual(['ask.restarted']);
      expect(bs.filter((b) => b.k === 'reply').map((b) => (b as { text: string }).text)).toEqual(['I need your approval.', 'Deleted.']);
      expect(shown(bs)).not.toContain('Answer the message above');
    }
  });
  const told = (bs: C.Block[]) => bs.flatMap((b) => b.k === 'user' ? ['person: ' + b.msg.text] : b.k === 'reply' ? ['agent: ' + b.text] : b.k === 'notice' ? [b.label] : []);
  it('an answer the line carries stays, as the person\'s own message below the agent\'s question', () => {
    for (const bounds of [[1, 3], [3]]) {
      expect(told(history(afterRestart(ASKED), bounds))).toEqual(['person: Delete the old photos', 'agent: I need your approval.', 'ask.restarted',
        'agent: Which folder?', 'person: old-photos', 'agent: Deleted.']);
    }
    const two = ASKED + '\nBefore the restart you asked the user: How many? / Since when?\nThe user has answered: Count: 12\nDate: May';
    expect(told(history(afterRestart(two), [1, 3])).slice(2)).toEqual(['ask.restarted', 'agent: Which folder?', 'person: old-photos',
      'agent: How many? / Since when?', 'person: Count: 12\nDate: May', 'agent: Deleted.']);
  });
  it('what can\'t be told apart in it stays whole, as the person\'s', () => {
    const bs = history(afterRestart(NOTE + '\nBefore the restart you asked the user: Which folder? old-photos'), [1, 3]);
    expect(told(bs).slice(2)).toEqual(['ask.restarted', 'person: Which folder? old-photos', 'agent: Deleted.']);
  });
  it('a person\'s message that only holds or begins with that line stays theirs', () => {
    for (const note of ['What does this mean? ' + NOTE, NOTE + ' What does this mean?', NOTE + '\nWhat does this mean?', '[The agent restarted]']) {
      const bs = history(afterRestart(note), [1, 3]);
      expect(bs.filter((b) => b.k === 'user')).toHaveLength(2);
      expect(shown(bs)).toContain(JSON.stringify(note).slice(1, -1));
      expect(shown(bs)).not.toContain('ask.restarted');
    }
  });

  it('a transcript whose provenance is not a word is refused', () => {
    const msgs = [{ role: 'user', provenance: 'Not A Word', blocks: [text('x')] }];
    expect(transcript({ session_id: 's1', after_turn: 0, turns_total: 1, turns_returned: 1, turn_boundaries: [0], messages: msgs }, 's1')).toBeNull();
  });
});

describe('a turn under review, live', () => {
  let SEQ = 0;
  const env = (type: string, data: unknown) => ({ seq: ++SEQ, incarnation: 'i1', turn_id: 'T1', event: { type, data } });
  const frame = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: env(type, data), now: 1 }) as unknown as L.Action;
  const run = (s: L.AskState, ...as: L.Action[]) => as.reduce((x, a) => L.reduce(x, a), s);
  const step = (o: Record<string, unknown> = {}) => ({ turn_id: 'T1', task_id: 'task_A', state: 'reviewing', round: 1, answer: 'provisional', ...o });
  const done = (o: Record<string, unknown> = {}) => ({ turn_id: 'T1', task_id: 'task_A', state: 'done', round: 1, answer: 'final', status: 'clean', counts: zero, spent: { usd: 0, tokens: 1, wall_ms: 1 }, ended_at: '2026-12-16T12:00:00Z', ...o });
  const turnOf = (s: L.AskState): C.TurnBlock => ({ s, users: [], noPrompt: true, marks: [], decided: [], startedAt: null, endedAt: null, history: false });
  const blocks = (s: L.AskState) => C.blocks({ ...C.emptyConv('s1'), turns: [turnOf(s)] }, 1);
  const replies = (s: L.AskState) => blocks(s).filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply');
  const started = () => run(L.initial(), { type: 'turn', turnId: 'T1' } as unknown as L.Action, frame('event.stream_chunk', { text: 'First answer.' }));

  it('marks the answer under review while the review runs, and not once it is over', () => {
    const s = run(started(), frame('event.auto_review', step()));
    expect(replies(s).map((r) => r.underReview)).toEqual([true]);
    const end = run(s, frame('event.auto_review', done()));
    expect(replies(end).map((r) => r.underReview)).toEqual([undefined]);
    expect(blocks(end).some((b) => b.k === 'notice' && b.label === 'ask.reviewCorrected')).toBe(false);
  });

  it('a correction: the first answer goes with the steps, and the line comes only when the review is over', () => {
    const correcting = run(started(), frame('event.auto_review', step({ state: 'correcting' })),
      frame('event.tool_call', { tool_id: 't9', name: 'bash', summary: '$ make' }),
      frame('event.tool_result', { tool_id: 't9', is_error: false }),
      frame('event.stream_chunk', { text: 'Second answer.' }));
    expect(replies(correcting).map((r) => [r.text, r.underReview])).toEqual([['Second answer.', true]]);
    expect(blocks(correcting).some((b) => b.k === 'notice' && b.label === 'ask.reviewCorrected')).toBe(false);
    const end = run(correcting, frame('event.auto_review', done({ round: 2, answer_revised: true, corrections: 1, effects_may_have_occurred: true, counts: { ...zero, fixed: 1 }, findings: [{ id: 'F1.1', round: 1, severity: 'high', status: 'fixed' }] })));
    expect(replies(end).map((r) => r.text)).toEqual(['Second answer.']);
    expect(blocks(end).some((b) => b.k === 'notice' && b.label === 'ask.reviewCorrected')).toBe(true);
    const notes = blocks(end).flatMap((b) => (b.k === 'trail' ? b.rows : [])).filter((r) => r.k === 'note').map((r) => (r as C.NoteRow).text);
    expect(notes).toContain('First answer.');
  });
});

describe('where the correction is, and what is said about it', () => {
  const notices = (bs: C.Block[]) => bs.filter((b): b is Extract<C.Block, { k: 'notice' }> => b.k === 'notice').map((b) => b.label);
  const replies = (bs: C.Block[]) => bs.filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply');

  it('an end-of-turn check before any answer says nothing about an earlier answer', () => {
    const bs = history([
      { role: 'user', blocks: [text('Fix the build')] },
      { role: 'assistant', blocks: [tool('t1')] },
      { role: 'user', blocks: [result('t1')] },
      { role: 'user', provenance: 'turn_check', blocks: [text('CHECK: did you finish?')] },
      { role: 'assistant', blocks: [text('Done.')] },
    ], [4]);
    expect(notices(bs)).toEqual([]);
    expect(replies(bs).map((r) => r.text)).toEqual(['Done.']);
    expect(shown(bs)).not.toContain('CHECK:');
  });

  it("an end-of-turn check after an answer is not called the review's", () => {
    const bs = history([
      { role: 'user', blocks: [text('Fix the build')] },
      { role: 'assistant', blocks: [text('Maybe done.')] },
      { role: 'user', provenance: 'turn_check', blocks: [text('CHECK: did you finish?')] },
      { role: 'assistant', blocks: [text('Done for real.')] },
    ], [3]);
    expect(notices(bs)).toEqual(['ask.reviewChecked']);
    expect(replies(bs).map((r) => r.text)).toEqual(['Done for real.']);
  });

  it("a person's follow-up after the corrected answer: the correction stays in its own part, and only the closing reply has the turn", () => {
    const bs = history([
      { role: 'user', blocks: [text('Fix the build')] },
      { role: 'assistant', blocks: [text('FIRST.')] },
      { role: 'user', provenance: 'auto_review', blocks: [text(FINDINGS)] },
      { role: 'assistant', blocks: [text('SECOND.')] },
      { role: 'user', blocks: [text('And the tests?')] },
      { role: 'assistant', blocks: [text('THIRD.')] },
    ], [5]);
    expect(bs.filter((b) => b.k === 'user')).toHaveLength(2);
    const r = replies(bs);
    expect(r.map((x) => x.text)).toEqual(['SECOND.', 'THIRD.']);
    expect(r.map((x) => x.turn)).toEqual([undefined, 0]);
    const at = (label: string) => bs.findIndex((b) => b.k === 'notice' && b.label === label);
    const second = bs.findIndex((b) => b.k === 'reply' && (b as { text: string }).text === 'SECOND.');
    expect(at('ask.reviewCorrected')).toBeGreaterThan(-1);
    expect(at('ask.reviewCorrected')).toBeLessThan(second);
    expect(shown(bs)).toContain('FIRST.');
    expect(shown(bs)).not.toContain('REVIEW FINDINGS');
  });

  it('a saved turn that may still run keeps its answer under review, with no line saying the correction is over', () => {
    const body = transcript({ session_id: 's1', after_turn: 0, turns_total: 1, turns_returned: 1, turn_boundaries: [1], messages: [
      { role: 'user', blocks: [text('Hi')] },
      { role: 'assistant', blocks: [text('Hello.')] },
      { role: 'user', blocks: [text('Fix the build')] },
      { role: 'assistant', blocks: [text('FIRST.')] },
      { role: 'user', provenance: 'auto_review', blocks: [text(FINDINGS)] },
      { role: 'assistant', blocks: [text('SECOND, half wr')] },
    ] }, 's1');
    if (!body) throw new Error('transcript refused');
    const progress = savedOf(body, 0).progress;
    const r = replies(progress);
    expect(r.map((x) => [x.text, x.underReview])).toEqual([['SECOND, half wr', true]]);
    expect(notices(progress)).not.toContain('ask.reviewCorrected');
    expect(shown(progress)).not.toContain('REVIEW FINDINGS');
  });

  it('provenance on an answer of the agent is refused', () => {
    const msgs = [{ role: 'user', blocks: [text('x')] }, { role: 'assistant', provenance: 'auto_review', blocks: [text('y')] }];
    expect(transcript({ session_id: 's1', after_turn: 0, turns_total: 1, turns_returned: 1, turn_boundaries: [1], messages: msgs }, 's1')).toBeNull();
  });
});

describe('a correction live, without a tool call', () => {
  let SEQ = 1000;
  const env = (type: string, data: unknown) => ({ seq: ++SEQ, incarnation: 'i1', turn_id: 'T1', event: { type, data } });
  const frame = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: env(type, data), now: 1 }) as unknown as L.Action;
  const run = (s: L.AskState, ...as: L.Action[]) => as.reduce((x, a) => L.reduce(x, a), s);
  const rv = (o: Record<string, unknown>) => frame('event.auto_review', { turn_id: 'T1', task_id: 'task_A', round: 1, answer: 'provisional', ...o });
  const turnOf = (s: L.AskState): C.TurnBlock => ({ s, users: [], noPrompt: true, marks: [], decided: [], startedAt: null, endedAt: null, history: false });
  const blocks = (s: L.AskState) => C.blocks({ ...C.emptyConv('s1'), turns: [turnOf(s)] }, 1);
  const replies = (s: L.AskState) => blocks(s).filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply').map((b) => b.text);
  const notes = (s: L.AskState) => blocks(s).flatMap((b) => (b.k === 'trail' ? b.rows : [])).filter((r) => r.k === 'note').map((r) => (r as C.NoteRow).text);
  const started = () => run(L.initial(), { type: 'turn', turnId: 'T1' } as unknown as L.Action, frame('event.stream_chunk', { text: 'A.' }));

  it('splits the first answer from the corrected one', () => {
    const s = run(started(), rv({ state: 'reviewing' }), rv({ state: 'correcting' }), frame('event.stream_chunk', { text: 'B.' }));
    expect(replies(s)).toEqual(['B.']);
    expect(notes(s)).toEqual(['A.']);
  });

  it('two corrections: only the last answer is the reply', () => {
    const s = run(started(), rv({ state: 'correcting' }), frame('event.stream_chunk', { text: 'B.' }),
      rv({ state: 'reviewing', round: 2 }), rv({ state: 'correcting', round: 2 }), frame('event.stream_chunk', { text: 'C.' }));
    expect(replies(s)).toEqual(['C.']);
    expect(notes(s)).toEqual(['A.', 'B.']);
  });

  it('a repeated correcting step of the same round opens nothing new', () => {
    const s = run(started(), rv({ state: 'correcting' }), frame('event.stream_chunk', { text: 'B' }), rv({ state: 'correcting' }), frame('event.stream_chunk', { text: '.' }));
    expect(replies(s)).toEqual(['B.']);
  });

  it('stopped before the corrected answer came: no reply, the first answer with the steps, and words that say so', () => {
    const s = run(started(), rv({ state: 'correcting' }));
    const ended: L.AskState = { ...s, terminal: { state: 'cancelled', code: '', retryAt: null, effects: false } };
    expect(replies(ended)).toEqual([]);
    expect(notes(ended)).toEqual(['A.']);
    const labels = blocks(ended).filter((b): b is Extract<C.Block, { k: 'notice' }> => b.k === 'notice').map((b) => b.label);
    expect(labels).toEqual(['ask.reviewNoAnswer']);
  });
});

describe('a correction and a person\'s follow-up that came before any new answer', () => {
  const notices = (bs: C.Block[]) => bs.filter((b): b is Extract<C.Block, { k: 'notice' }> => b.k === 'notice').map((b) => b.label);
  it('the earlier answer goes with the steps, and only the answer after the follow-up is a reply', () => {
    const bs = history([
      { role: 'user', blocks: [text('Fix the build')] },
      { role: 'assistant', blocks: [text('FIRST.')] },
      { role: 'user', provenance: 'auto_review', blocks: [text(FINDINGS)] },
      { role: 'user', blocks: [text('And the tests?')] },
      { role: 'assistant', blocks: [text('SECOND.')] },
    ], [4]);
    expect(bs.filter((b) => b.k === 'reply').map((b) => (b as { text: string }).text)).toEqual(['SECOND.']);
    expect(shown(bs)).toContain('FIRST.');
    expect(notices(bs)).toEqual(['ask.reviewSentFindings']);
    expect(shown(bs)).not.toContain('REVIEW FINDINGS');
  });

  it('an end-of-turn check the agent answered nothing after leaves its answer standing', () => {
    const bs = history([
      { role: 'user', blocks: [text('Fix the build')] },
      { role: 'assistant', blocks: [text('Done.')] },
      { role: 'user', provenance: 'turn_check', blocks: [text('CHECK: did you finish?')] },
    ], [2]);
    expect(bs.filter((b) => b.k === 'reply').map((b) => (b as { text: string }).text)).toEqual(['Done.']);
    expect(notices(bs)).toEqual([]);
  });
});

describe('unanswered checks, cut replies and a correcting step after the report', () => {
  const notices = (bs: C.Block[]) => bs.filter((b): b is Extract<C.Block, { k: 'notice' }> => b.k === 'notice').map((b) => b.label);
  const replyTexts = (bs: C.Block[]) => bs.filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply').map((b) => b.text);

  it('an unanswered end-of-turn check right before a follow-up erases nothing: both answers stand', () => {
    const bs = history([
      { role: 'user', blocks: [text('Fix the build')] },
      { role: 'assistant', blocks: [text('FIRST.')] },
      { role: 'user', provenance: 'turn_check', blocks: [text('CHECK: did you finish?')] },
      { role: 'user', blocks: [text('And the tests?')] },
      { role: 'assistant', blocks: [text('SECOND.')] },
    ], [4]);
    expect(replyTexts(bs)).toEqual(['FIRST.', 'SECOND.']);
    expect(notices(bs)).toEqual([]);
  });

  let SEQ = 5000;
  const env = (type: string, data: unknown) => ({ seq: ++SEQ, incarnation: 'i1', turn_id: 'T1', event: { type, data } });
  const frame = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: env(type, data), now: 1 }) as unknown as L.Action;
  const run = (s: L.AskState, ...as: L.Action[]) => as.reduce((x, a) => L.reduce(x, a), s);
  const rv = (o: Record<string, unknown>) => frame('event.auto_review', { turn_id: 'T1', task_id: 'task_A', round: 1, answer: 'provisional', ...o });
  const turnOf = (s: L.AskState): C.TurnBlock => ({ s, users: [], noPrompt: true, marks: [], decided: [], startedAt: null, endedAt: null, history: false });
  const blocks = (s: L.AskState) => C.blocks({ ...C.emptyConv('s1'), turns: [turnOf(s)] }, 1);
  const ended = (s: L.AskState): L.AskState => ({ ...s, terminal: { state: 'cancelled', code: '', retryAt: null, effects: false } });
  const started = () => run(L.initial(), { type: 'turn', turnId: 'T1' } as unknown as L.Action, frame('event.stream_chunk', { text: 'FIRST.' }));

  it('a progress line before a step is no answer: no reply, and the words say the turn ended before it answered again', () => {
    const s = ended(run(started(), rv({ state: 'correcting' }), frame('event.stream_chunk', { text: 'Working on it.' }),
      frame('event.tool_call', { tool_id: 't1', name: 'bash', summary: '$ make' }), frame('event.tool_result', { tool_id: 't1', is_error: false })));
    expect(replyTexts(blocks(s))).toEqual([]);
    expect(notices(blocks(s))).toEqual(['ask.reviewNoAnswer']);
  });

  it('a reply cut at the limit claims nothing about what came after: the neutral words', () => {
    const s = ended({ ...run(started(), rv({ state: 'correcting' })), cut: true });
    expect(notices(blocks(s))).toEqual(['ask.reviewSentFindings']);
  });

  it('a correcting step after a report read back still splits the answers (the report stands)', () => {
    const zero = { open: 0, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 };
    const report = agent.parseAutoReview({ turn_id: 'T1', task_id: 'task_A', state: 'done', round: 1, answer: 'final', status: 'clean', answer_revised: true, corrections: 1,
      effects_may_have_occurred: true, counts: { ...zero, fixed: 1 }, findings: [{ id: 'F1.1', round: 1, severity: 'high', status: 'fixed' }], spent: { usd: 0, tokens: 1, wall_ms: 1 }, ended_at: '2026-12-16T12:00:00Z' });
    if (!report || report.state !== 'done') throw new Error('fixture refused');
    const s = ended(run(started(), rv({ state: 'reviewing' }), { type: 'reviewReport', report } as L.Action, rv({ state: 'correcting' }), frame('event.stream_chunk', { text: 'SECOND.' })));
    expect(s.review?.state).toBe('done');
    expect(replyTexts(blocks(s))).toEqual(['SECOND.']);
    expect(JSON.stringify(blocks(s))).toContain('FIRST.');
  });
});

describe('a correction this page never saw, and a gap in the turn', () => {
  let SEQ = 9000;
  const env = (type: string, data: unknown) => ({ seq: ++SEQ, incarnation: 'i1', turn_id: 'T1', event: { type, data } });
  const frame = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: env(type, data), now: 1 }) as unknown as L.Action;
  const run = (s: L.AskState, ...as: L.Action[]) => as.reduce((x, a) => L.reduce(x, a), s);
  const rv = (o: Record<string, unknown>) => frame('event.auto_review', { turn_id: 'T1', task_id: 'task_A', round: 1, answer: 'provisional', ...o });
  const turnOf = (s: L.AskState): C.TurnBlock => ({ s, users: [], noPrompt: true, marks: [], decided: [], startedAt: null, endedAt: null, history: false });
  const blocks = (s: L.AskState) => C.blocks({ ...C.emptyConv('s1'), turns: [turnOf(s)] }, 1);
  const ended = (s: L.AskState): L.AskState => ({ ...s, terminal: { state: 'completed', code: '', retryAt: null, effects: true } });
  const notices = (bs: C.Block[]) => bs.filter((b): b is Extract<C.Block, { k: 'notice' }> => b.k === 'notice').map((b) => b.label);
  const replyTexts = (bs: C.Block[]) => bs.filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply').map((b) => b.text);
  const zero = { open: 0, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 };
  const revised = agent.parseAutoReview({ turn_id: 'T1', task_id: 'task_A', state: 'done', round: 1, answer: 'final', status: 'clean', answer_revised: true, corrections: 1,
    effects_may_have_occurred: true, counts: { ...zero, fixed: 1 }, findings: [{ id: 'F1.1', round: 1, severity: 'high', status: 'fixed' }], spent: { usd: 0, tokens: 1, wall_ms: 1 }, ended_at: '2026-12-16T12:00:00Z' });
  if (!revised || revised.state !== 'done') throw new Error('fixture refused');
  const started = () => run(L.initial(), { type: 'turn', turnId: 'T1' } as unknown as L.Action, frame('event.stream_chunk', { text: 'FIRST.' }));

  it('a report says the answer was replaced but this page never saw the correction: no answer is shown as final', () => {
    const s = ended(run(started(), rv({ state: 'reviewing' }), { type: 'reviewReport', report: revised } as L.Action));
    expect(replyTexts(blocks(s))).toEqual([]);
    expect(notices(blocks(s))).toEqual(['ask.reviewAnswerMissing']);
    expect(JSON.stringify(blocks(s))).toContain('FIRST.');
  });

  it('the same, then settled from the saved transcript: its corrected answer is final, whole, and no line says it is missing', () => {
    // (unchecked: the page lost part of the turn; the saved read proves the turn and holds the corrected answer)
    const s: L.AskState = { ...ended(run(started(), rv({ state: 'reviewing' }), { type: 'reviewReport', report: revised } as L.Action)),
      rejectPending: true, rejectWhy: 'unchecked', rejectFrom: { seg: 0, len: 0, replyLen: 0, cut: false }, cut: true };
    const body = { session_id: 's1', after_turn: 0, turns_total: 1, turns_returned: 1, turn_boundaries: [1],
      messages: [{ role: 'user', blocks: [text('Fix it')] }, { role: 'assistant', blocks: [text('SECOND.')] }], turn_boundary_ids: ['T1'], saved_turns: { T1: 1 } };
    const t = transcript(body, 's1')!;
    const bs = C.blocks({ ...C.emptyConv('s1'), turns: [turnOf(s)], saved: savedOf(t, 0, provenTurns(body, t), turnIds(body, t)) }, 1);
    const live = bs.filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply' && !b.key.startsWith('saved-'));
    expect(live.map((b) => [b.text, b.final, b.cut])).toEqual([['SECOND.', true, false]]);
    expect(notices(bs)).not.toContain('ask.reviewAnswerMissing');
    expect(notices(bs)).not.toContain('ask.uncheckedWithheld');
  });

  it('a gap in the turn: no claim that the agent never answered again', () => {
    const s = ended({ ...run(started(), rv({ state: 'correcting' })), gap: true });
    expect(notices(blocks(s))).toEqual(['ask.reviewSentFindings']);
  });
});

describe('several corrections, a follow-up, and a filtered or refused response that ends the turn', () => {
  let SEQ = 12000;
  const env = (type: string, data: unknown) => ({ seq: ++SEQ, incarnation: 'i1', turn_id: 'T1', event: { type, data } });
  const frame = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: env(type, data), now: 1 }) as unknown as L.Action;
  const run = (s: L.AskState, ...as: L.Action[]) => as.reduce((x, a) => L.reduce(x, a), s);
  const rv = (o: Record<string, unknown>) => frame('event.auto_review', { turn_id: 'T1', task_id: 'task_A', round: 1, answer: 'provisional', ...o });
  const ended = (s: L.AskState): L.AskState => ({ ...s, terminal: { state: 'completed', code: '', retryAt: null, effects: true } });
  const zero = { open: 0, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 };
  const report = (corrections: number) => {
    const r = agent.parseAutoReview({ turn_id: 'T1', task_id: 'task_A', state: 'done', round: corrections + 1, answer: 'final', status: 'clean', answer_revised: true, corrections,
      effects_may_have_occurred: true, counts: { ...zero, fixed: corrections },
      findings: Array.from({ length: corrections }, (_, i) => ({ id: `F${i + 1}.1`, round: i + 1, severity: 'high', status: 'fixed' })),
      spent: { usd: 0, tokens: 1, wall_ms: 1 }, ended_at: '2026-12-16T12:00:00Z' });
    if (!r || r.state !== 'done') throw new Error('fixture refused');
    return { type: 'reviewReport', report: r } as L.Action;
  };
  const started = () => run(L.initial(), { type: 'turn', turnId: 'T1' } as unknown as L.Action, frame('event.stream_chunk', { text: 'FIRST.' }));
  const turnOf = (s: L.AskState, more: Partial<C.TurnBlock> = {}): C.TurnBlock => ({ s, users: [], noPrompt: true, marks: [], decided: [], startedAt: null, endedAt: null, history: false, ...more });
  const view = (tb: C.TurnBlock, users: Record<string, C.UserMsg> = {}) => C.blocks({ ...C.emptyConv('s1'), users, turns: [tb] }, 1);
  const replyTexts = (bs: C.Block[]) => bs.filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply').map((b) => b.text);
  const notices = (bs: C.Block[]) => bs.filter((b): b is Extract<C.Block, { k: 'notice' }> => b.k === 'notice').map((b) => b.label);

  it('an earlier correction missed, the last one seen with its answer: that answer is the reply', () => {
    const s = ended(run(started(), rv({ state: 'reviewing' }), rv({ state: 'reviewing', round: 2 }), rv({ state: 'correcting', round: 2 }),
      frame('event.stream_chunk', { text: 'FINAL.' }), report(2)));
    expect(replyTexts(view(turnOf(s)))).toEqual(['FINAL.']);
    expect(notices(view(turnOf(s)))).not.toContain('ask.reviewAnswerMissing');
  });

  it('two corrections with no text between them: each round is kept, and the answer after them stands', () => {
    const s = ended(run(started(), rv({ state: 'correcting' }), rv({ state: 'reviewing', round: 2 }), rv({ state: 'correcting', round: 2 }),
      frame('event.stream_chunk', { text: 'FINAL.' }), report(2)));
    expect(s.fixes.map((f) => f.round)).toEqual([1, 2]);
    expect(replyTexts(view(turnOf(s)))).toEqual(['FINAL.']);
  });

  it("a missed correction, then a person's follow-up: the reviewed answer is not shown as final, the follow-up's answer is", () => {
    let s = run(started(), rv({ state: 'reviewing' }));
    s = run(s, { type: 'split' } as L.Action, frame('event.stream_chunk', { text: 'AFTER THE FOLLOW-UP.' }), report(1));
    const u2: C.UserMsg = { id: 'u2', text: 'And the tests?', at: 0, key: '', via: 'turn', state: 'sent', reason: '', turnId: null, commandId: null };
    const tb = turnOf(ended(s), { users: ['u2'], marks: [{ user: 'u2', step: 0, seg: 1 }] });
    const bs = view(tb, { u2 });
    expect(replyTexts(bs)).toEqual(['AFTER THE FOLLOW-UP.']);
    expect(notices(bs)).toEqual(['ask.reviewAnswerMissing']);
    expect(JSON.stringify(bs)).toContain('FIRST.');
  });

  it('a filtered or refused response that ends the turn: its text goes on its error frame, earlier text stays; a receipt alone drops nothing', () => {
    const done = () => frame('event.stream_done', { input_tokens: 1, output_tokens: 1, cache_read_tokens: 0, cache_creation_tokens: 0 });
    for (const code of ['content_filter', 'refusal']) {
      const base = run(L.initial(), { type: 'turn', turnId: 'T1' } as unknown as L.Action, frame('event.stream_chunk', { text: 'Looking. ' }), done(),
        frame('event.stream_chunk', { text: 'VERDICT' }), done());
      const byError = run(base, frame('event.error', { code }));
      expect(byError.segs.join('')).toBe('Looking. ');
      // Both: the text goes once.
      expect(run(byError, { type: 'receipt', body: { turn_id: 'T1', state: 'failed', error_code: code } } as L.Action).segs.join('')).toBe('Looking. ');
      // A receipt first drops nothing (it cannot tell which response was rejected); the error frame after it does.
      const receiptFirst = run(L.initial(), { type: 'turn', turnId: 'T1' } as unknown as L.Action, frame('event.stream_chunk', { text: 'Looking. ' }), done(),
        { type: 'receipt', body: { turn_id: 'T1', state: 'failed', error_code: code } } as L.Action);
      expect(receiptFirst.segs.join('')).toBe('Looking. ');
      const thenFrames = run(receiptFirst, frame('event.stream_chunk', { text: 'VERDICT' }), done(), frame('event.error', { code }));
      expect(thenFrames.segs.join('')).toBe('Looking. ');
    }
  });
});

