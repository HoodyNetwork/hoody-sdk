// As the owner saw it on 30 December 2026: a turn whose automatic review had run stood twice in its chat, once from the saved record and
// once as this visit saw it. One turn is drawn once, at every moment: while it runs, under review, in the moment between its end and the
// next read of the record, and after it; also when the chat was left and opened again, or the page loaded again. The same words sent twice
// are two messages.
import { beforeEach, describe, expect, it } from 'vitest';
import * as C from './conv';
import { Conversations } from './conversation';
import { AskEngine, resetSignHoldsForTests, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock, type Beat } from './fake';
import type { AskStore } from './logic';

beforeEach(() => { resetSignHoldsForTests(); });

const ACCOUNT = '64f0ada00000000000000001', REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const ASK = 'Make a test page with an animation', ANSWER = 'The page is running.';
const zero = { open: 0, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 };
const report = (o: Record<string, unknown> = {}): Beat => ({ k: 'review', data: { task_id: 'task_A', state: 'done', round: 1, answer: 'final', status: 'incomplete', reason: 'auto_review_failed',
  counts: zero, spent: { usd: 0, tokens: 10, wall_ms: 1000 }, ended_at: '2026-12-30T09:46:00Z', ...o } });
const reviewing: Beat = { k: 'review', data: { task_id: 'task_A', state: 'reviewing', round: 1, answer: 'provisional', max_rounds: 2 } };
// (the live line of a step and the one read from the record are not worded the same)
const WORK: Beat[] = [
  { k: 'tool', name: 'bash', summary: 'Make the folder', input: { command: 'mkdir page' } },
  { k: 'tool', name: 'write_file', summary: 'Write the page', input: { path: '/home/user/page/index.html', content: 'x' } },
  { k: 'text', text: ANSWER },
];
const REVIEWED: Beat[] = [...WORK, reviewing, reviewing, reviewing, report()];

function setup(script: Beat[][]) {
  let st: AskStore = { v: 1, a: {} };
  const store: StoreIO = { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
  const clock = manualClock();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 100, realms: [REALM], namesTurns: true, script }, clock);
  const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
  const flush = async (ms = 0, each?: () => void) => {
    await drain();
    for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); each?.(); }
  };
  const page = (own: Conversations) => new AskEngine(slot, agent, store, clock, { conversations: own });
  return { agent, flush, page };
}
const drawn = (e: AskEngine) => {
  const bs = C.blocks(e.getSnapshot().conv, 0);
  return {
    said: bs.flatMap((b) => (b.k === 'user' ? [b.msg.text] : [])),
    replies: bs.flatMap((b) => (b.k === 'reply' && b.text ? [b.text] : [])),
    steps: bs.reduce((n, b) => n + (b.k === 'trail' ? b.total : 0), 0),
    reviews: bs.filter((b) => b.k === 'review').length,
    flows: bs.filter((b) => b.k === 'flow').length,
    ids: bs.flatMap((b) => (b.k === 'trail' ? b.rows.flatMap((r) => (r.k === 'step' ? [r.step.id] : [])) : [])),
  };
};
const once = { said: [ASK], replies: [ANSWER], steps: 2, reviews: 1 };

describe('a turn with an automatic review stands once', () => {
  it('the chat stays open: at every moment and at the end', async () => {
    const t = setup([REVIEWED]), eng = t.page(new Conversations());
    eng.open();
    await t.flush();
    eng.send(ASK);
    let most = 0;
    await t.flush(20_000, () => { most = Math.max(most, drawn(eng).said.length); });
    expect(eng.getSnapshot().status).toBeNull();
    expect(drawn(eng)).toMatchObject(once);
    expect(most).toBe(1);
  });

  for (const reload of [false, true]) for (const at of [150, 250, 350, 450, 550, 650, 750, 850]) {
    it(`${reload ? 'the page loaded again' : 'left and opened again'} ${at} ms after it was sent`, async () => {
      const t = setup([REVIEWED]), own = new Conversations();
      let eng = t.page(own);
      eng.open();
      await t.flush();
      eng.send(ASK);
      await t.flush(at);
      eng.end();
      await t.flush(30);
      eng = t.page(reload ? new Conversations() : own);
      eng.open();
      let most = 0;
      await t.flush(20_000, () => { most = Math.max(most, drawn(eng).said.length); });
      expect(drawn(eng).said).toEqual([ASK]);
      expect(drawn(eng).replies).toEqual([ANSWER]);
      expect(drawn(eng).steps).toBe(2);
      expect(most).toBe(1);
    });
  }

  it('the same words sent twice are two messages with two answers', async () => {
    const t = setup([REVIEWED, REVIEWED]), eng = t.page(new Conversations());
    eng.open();
    await t.flush();
    eng.send(ASK);
    await t.flush(20_000);
    eng.send(ASK);
    await t.flush(20_000);
    expect(drawn(eng)).toMatchObject({ said: [ASK, ASK], replies: [ANSWER, ANSWER], steps: 4, reviews: 2 });
  });

  // (the owner's second picture: after the next question the reviewed turn stood below it, with the saved copy still above)
  for (const leave of [false, true]) {
    it(`a second question after it${leave ? ', the chat left and opened again between' : ''}: both once, in the order of their time, also after a reload`, async () => {
      const t = setup([REVIEWED, [{ k: 'text', text: 'It gave no answer.' }]]), own = new Conversations();
      let eng = t.page(own);
      eng.open();
      await t.flush();
      eng.send(ASK);
      if (leave) {
        await t.flush(550);
        eng.end();
        await t.flush(30);
        eng = t.page(own);
        eng.open();
      }
      await t.flush(20_000);
      eng.send('What did the reviewer say?');
      let most = 0;
      await t.flush(20_000, () => { most = Math.max(most, drawn(eng).said.length); });
      expect(most).toBe(2);
      expect(drawn(eng)).toMatchObject({ said: [ASK, 'What did the reviewer say?'], replies: [ANSWER, 'It gave no answer.'], steps: 2, reviews: 1 });
      eng.end();
      await t.flush(30);
      eng = t.page(new Conversations());
      eng.open();
      await t.flush(20_000);
      expect(drawn(eng)).toMatchObject({ said: [ASK, 'What did the reviewer say?'], replies: [ANSWER, 'It gave no answer.'], steps: 2 });
    });
  }

  it('a correction and a message sent into it: every message and the last answer once', async () => {
    const t = setup([[...WORK, reviewing, { k: 'review', data: { task_id: 'task_A', state: 'correcting', round: 1, answer: 'provisional', max_rounds: 2 } },
      { k: 'text', text: 'Repaired.' }, report({ status: 'clean', reason: undefined, answer_revised: true, corrections: 1, effects_may_have_occurred: true, round: 2 })]]);
    const eng = t.page(new Conversations());
    eng.open();
    await t.flush();
    eng.send(ASK);
    await t.flush(150);
    eng.send('Make it blue');
    await t.flush(20_000);
    const at = drawn(eng);
    expect(at.said).toEqual([ASK, 'Make it blue']);
    expect(new Set(at.replies).size).toBe(at.replies.length);
    expect(at.replies.at(-1)).toBe('Repaired.');
    expect(at.reviews).toBe(1);
    expect(new Set(at.ids).size).toBe(at.ids.length);
  });

  for (const later of [100, 200, 400, 700]) it(`a message sent into it, then the page loaded again ${later} ms later: both messages, every step and the review once`, async () => {
    const t = setup([[...WORK, ...WORK.slice(0, 1), reviewing, reviewing, reviewing, reviewing, report()]]);
    let eng = t.page(new Conversations());
    eng.open();
    await t.flush();
    eng.send(ASK);
    await t.flush(150);
    eng.send('Make it blue');
    await t.flush(later);
    eng.end();
    await t.flush(30);
    eng = t.page(new Conversations());
    eng.open();
    await t.flush(20_000);
    const at = drawn(eng);
    expect(at.said).toEqual([ASK, 'Make it blue']);
    expect(new Set(at.ids).size).toBe(at.ids.length);
    expect(at.reviews).toBe(1);
  });

  it('a reviewed turn that saved a workflow: its line, its steps and its answer once', async () => {
    const t = setup([[{ k: 'tool', name: 'upsert_workflow', summary: 'nightly', input: { name: 'nightly', steps: [] } }, { k: 'text', text: ANSWER }, reviewing, report()]]);
    const eng = t.page(new Conversations());
    eng.open();
    await t.flush();
    eng.send(ASK);
    await t.flush(20_000);
    expect(drawn(eng)).toMatchObject({ said: [ASK], replies: [ANSWER], steps: 1, reviews: 1, flows: 1 });
  });

  it('its time and cost stay with it', async () => {
    const t = setup([REVIEWED]), eng = t.page(new Conversations());
    eng.open();
    await t.flush();
    eng.send(ASK);
    await t.flush(20_000);
    const trail = C.blocks(eng.getSnapshot().conv, 0).filter((b) => b.k === 'trail');
    expect(trail).toHaveLength(1);
    expect(trail[0]).toMatchObject({ ms: expect.any(Number) });
  });
});
