// Vitest: a workflow's question with choices, from the agent's frame to the answer. The agent names the choices in `rich_options`
// (title, description, has_user_input) and leaves `options` null; it takes a choice's title alone, with the person's words
// in `text` for a choice that asks for them, and refuses anything else with 400 and a reason while the question stays parked. Real engine, real journal, FakeAgent.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { engineActive, liveDeps, WAIT_MS, type ActiveDeps } from './active';
import type { AskEngine } from './engine';
import type { Beat } from './fake';
import { answerBody, gateOf } from './logic';
import { HANDLE, REALM, posts, world, type World } from './accept/env';

let w: World | null = null;
afterEach(() => { w?.dispose(); w = null; vi.restoreAllMocks(); });

/** The choices of the built-in Plan workflow, as the agent sends them. */
const PLAN = [
  { title: 'Accept', description: 'Approve the plan and proceed to execution' },
  { title: 'Modify', description: 'Provide feedback to refine the plan', has_user_input: true },
  { title: 'Reject', description: 'Reject the plan and stop the workflow' },
];
const REF = { id: 'gate-1', generation: 2 };
const frame = (more: object = {}) => ({ question: 'Review the plan above.', options: null, rich_options: PLAN, category: 'Review', question_id: 7, ...more });
const gate = (more: object = {}) => gateOf(REF, 'question', frame(more));

describe('the choices of a question', () => {
  it('are read from rich_options, with options null', () => {
    expect(gate()).toMatchObject({
      question: 'Review the plan above.', options: [],
      choices: [
        { title: 'Accept', description: 'Approve the plan and proceed to execution', input: false },
        { title: 'Modify', description: 'Provide feedback to refine the plan', input: true },
        { title: 'Reject', description: 'Reject the plan and stop the workflow', input: false },
      ],
    });
  });
  it('a question without them has none, and keeps its options', () => {
    expect(gate({ rich_options: undefined, options: ['3000', '8080'] })).toMatchObject({ options: ['3000', '8080'] });
    for (const none of [undefined, null, [], 'x', [{ description: 'no title' }, { title: ' ' }, null, 3]]) expect(gate({ rich_options: none }).choices, JSON.stringify(none)).toBeUndefined();
  });
  it('an entry without a title is left out, the others stay', () => {
    expect(gate({ rich_options: [{ title: '' }, { title: 'Stop' }] }).choices).toEqual([{ title: 'Stop', description: '', input: false }]);
  });
});

describe('the answer to a choice', () => {
  const id = { gate_id: 'gate-1', generation: 2 };
  it('is the choice\'s title, exactly as the agent wrote it', () => {
    expect(answerBody(gate(), { choice: 'Accept' })).toEqual({ ...id, answer: 'Accept' });
  });
  it('carries the person\'s words in text, for a choice that asks for them', () => {
    expect(answerBody(gate(), { choice: 'Modify', text: 'Use Postgres' })).toEqual({ ...id, answer: 'Modify', text: 'Use Postgres' });
    expect(answerBody(gate(), { choice: 'Modify', text: '  ' })).toEqual({ ...id, answer: 'Modify' });
  });
  it('no words go with a choice that asks for none', () => {
    expect(answerBody(gate(), { choice: 'Accept', text: 'and hurry' })).toEqual({ ...id, answer: 'Accept' });
  });
  it('nothing but a choice is an answer here', () => {
    for (const v of ['Accept please', 'accept', { choice: 'Later' }, { choice: 'modify' }, {}, null]) expect(answerBody(gate(), v), JSON.stringify(v)).toBeNull();
  });
  it('a question with plain options or none is answered as before', () => {
    expect(answerBody(gate({ rich_options: null, options: ['3000'] }), '3000')).toEqual({ ...id, answer: '3000' });
    expect(answerBody(gate({ rich_options: null }), 'my own words')).toEqual({ ...id, answer: 'my own words' });
    expect(answerBody(gate({ rich_options: null, questions: [{ id: 'a', question: 'A?' }] }), { a: 'one' })).toEqual({ ...id, answers: { a: 'one' } });
  });
});

function sourceOf(x: World, eng: AskEngine, sid: string) {
  const live = liveDeps();
  const d: ActiveDeps = {
    approvers: live.approvers,
    leases: { track: () => ({ set: () => undefined, close: () => undefined }), state: () => ({ phase: 'held' }), subscribe: () => () => undefined } as any,
    pending: (h) => x.j.pending(h), onPending: (fn) => x.j.subscribe(fn), set: (fn, ms) => x.clock.set(fn, ms), clear: (id) => x.clock.clear(id),
    decode: live.decode, waitMs: WAIT_MS,
  };
  return engineActive({ current: () => eng, release: () => undefined }, { computer: HANDLE, realm: REALM, sid }, () => ({ computer: 'atlas', realm: 'Personal' }), d);
}
const asks: Beat = { k: 'question', question: 'Review the plan above.', options: [], rich: PLAN };
async function parked(script: Beat[] = [asks, { k: 'text', text: 'Done.' }]) {
  w = world({ script: [script] });
  const first = await w.dock();
  first.setAuto(false);
  first.send('Plan a small shop');
  await w.flush(500);
  const sid = first.record!.s!;
  const eng = w.pinned(sid);
  eng.open();
  await w.flush(500);
  const src = sourceOf(w, eng, sid);
  return { src, eng, card: () => src.snapshot().gates[0] };
}
const sent = () => posts(w!.agent, 'answer').map((x) => (x[1] as any)[1]);

describe('a chat whose workflow asks', () => {
  it('shows the choices and takes one, once', async () => {
    const { src, card } = await parked();
    expect(card()!.gate.choices!.map((c) => c.title)).toEqual(['Accept', 'Modify', 'Reject']);
    const p = src.answer(card()!.ref, { choice: 'Accept' });
    await w!.flush(1000);
    expect(await p).toEqual({ k: 'done' });
    expect(sent()).toEqual([{ gate_id: expect.any(String), generation: 1, answer: 'Accept' }]);
    expect(src.snapshot().gates).toEqual([]);
  });
  it('two quick presses on Send answer send it once', async () => {
    const { src, card } = await parked();
    const { ref } = card()!;
    const twice = [src.answer(ref, { choice: 'Accept' }), src.answer(ref, { choice: 'Accept' })];
    await w!.flush(1000);
    await Promise.all(twice);
    expect(sent()).toHaveLength(1);
  });
  it('sends the words of Modify beside its title', async () => {
    const { src, card } = await parked();
    const p = src.answer(card()!.ref, { choice: 'Modify', text: 'Use Postgres' });
    await w!.flush(1000);
    expect(await p).toEqual({ k: 'done' });
    expect(sent()).toEqual([expect.objectContaining({ answer: 'Modify', text: 'Use Postgres' })]);
  });
  it('a refused answer leaves the question with the agent\'s reason, and the next answer takes the reason away', async () => {
    const { src, card } = await parked();
    const no = vi.spyOn(w!.agent, 'answer').mockImplementationOnce(() => Promise.reject({ kind: 'invalid', status: 400, code: 'bad_request', data: { error: 'bad_request', code: 'bad_request', message: 'the answer names none of the question\'s options (Accept, Modify, Reject)' } }));
    const p = src.answer(card()!.ref, { choice: 'Accept' });
    await w!.flush(1000);
    expect(await p).toEqual({ k: 'refused', code: 'not_applied' });
    expect(no).toHaveBeenCalledTimes(1);
    expect(card()).toMatchObject({ decision: null, answerRefused: 'the answer names none of the question\'s options (Accept, Modify, Reject)' });
    const again = src.answer(card()!.ref, { choice: 'Reject' });
    expect(card()!.answerRefused).toBeUndefined();
    await w!.flush(1000);
    expect(await again).toEqual({ k: 'done' });
  });
  it('a refusal without words is said all the same', async () => {
    const { src, card } = await parked();
    vi.spyOn(w!.agent, 'answer').mockImplementationOnce(() => Promise.reject({ kind: 'invalid', status: 400, code: 'bad_request' }));
    void src.answer(card()!.ref, { choice: 'Accept' });
    await w!.flush(1000);
    expect(card()!.answerRefused).toBe('');
  });
  it('a question that is gone, or an answer that may have arrived, is no such refusal', async () => {
    for (const e of [{ status: 409, code: 'stale_gate' }, { status: 502, pending: true }]) {
      const { src, card } = await parked();
      vi.spyOn(w!.agent, 'answer').mockImplementationOnce(() => Promise.reject(e));
      void src.answer(card()!.ref, { choice: 'Accept' });
      await w!.flush(1000);
      expect(card()?.answerRefused, e.code ?? 'lost').toBeUndefined();
      w!.dispose();
    }
  });
});

describe('an approval refused by the agent', () => {
  it('stays as it was: the card is answerable again, and no reason of an answer stands on it', async () => {
    const { src, card } = await parked([{ k: 'confirm', tool: 'bash', params: { command: 'ls' } }, { k: 'text', text: 'Done.' }]);
    vi.spyOn(w!.agent, 'confirm').mockImplementationOnce(() => Promise.reject({ kind: 'invalid', status: 400, code: 'bad_request', data: { message: 'no' } }));
    const p = src.decide(card()!.ref, { choice: 'once' });
    await w!.flush(1000);
    expect(await p).toEqual({ k: 'refused', code: 'not_applied' });
    expect(card()).toMatchObject({ decision: null, held: null });
    expect(card()).not.toHaveProperty('answerRefused');
  });
});
