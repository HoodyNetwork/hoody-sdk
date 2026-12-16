// The engine and the automatic review (event.auto_review). A turn's own review is the turn's: its steps and its report land on that
// turn (the block after its reply), dated from the first step this page saw live. A review a person asked for (turn id "review:…")
// is the session's, never a turn row: the snapshot carries it, and its Stop is the cancel of its task, sent once. The cancel's 200
// says only "forwarded" (stopping); a lost answer is unknown, and only Check again (a read of the reports) ends that wait.
import { describe, expect, it } from 'vitest';
import * as C from './conv';
import { AskEngine, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock, type Beat } from './fake';
import type { AskStore } from './logic';

const ACCOUNT = '64f0ada00000000000000001';
const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const zero = { open: 0, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 };
const spent = { usd: 0, tokens: 10, wall_ms: 1000 };

function memStore(): StoreIO {
  let st: AskStore = { v: 1, a: {} };
  return { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
}

async function setup(script: Beat[][] = [[{ k: 'text', text: 'Done.' }]]) {
  const clock = manualClock();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 10, realms: [REALM], script }, clock);
  const eng = new AskEngine(slot, agent, memStore(), clock);
  const flush = async (ms = 0) => {
    const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
    await drain();
    for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); }
  };
  eng.open();
  await flush();
  eng.send('Fix the build');
  await flush(2000);
  const sid = eng.record!.s!;
  const log = (agent as unknown as { log: [string, unknown[]][] }).log;
  const calls = (m: string) => log.filter(([n]) => n === m).map(([, a]) => a);
  const blocks = () => C.blocks({ ...(eng.getSnapshot() as unknown as { conv: C.Conv }).conv, saved: undefined } as C.Conv, clock.now());
  return { clock, agent, eng, flush, sid, calls, blocks, rq: () => eng.getSnapshot().requestedReview };
}

const reqStep = { turn_id: 'review:req_1', task_id: 'task_R1', state: 'reviewing', round: 1, requested: true };
const reqDone = {
  turn_id: 'review:req_1', task_id: 'task_R1', state: 'done', round: 1, requested: true, status: 'interrupted', reason: 'auto_review_interrupted',
  counts: zero, spent, ended_at: '2026-12-16T12:00:00Z',
};

describe("a turn's own review", () => {
  it('lands on its turn, after the reply, dated from its first live step, and ends with the report', async () => {
    const t = await setup([[
      { k: 'text', text: 'Done.' },
      { k: 'review', data: { task_id: 'task_A', state: 'reviewing', round: 1, answer: 'provisional', max_rounds: 2 } },
      { k: 'review', data: { task_id: 'task_A', state: 'done', round: 1, answer: 'final', status: 'clean', counts: zero, spent, ended_at: '2026-12-16T12:00:00Z' } },
    ]]);
    const bs = t.blocks();
    const ri = bs.findIndex((b) => b.k === 'review');
    expect(ri).toBeGreaterThan(-1);
    expect(bs.slice(0, ri).some((b) => b.k === 'reply')).toBe(true);
    const rv = bs[ri] as Extract<C.Block, { k: 'review' }>;
    expect(rv.review.state).toBe('done');
    expect(rv.review.state === 'done' && rv.review.status).toBe('clean');
    expect(typeof rv.since).toBe('number');
    expect(t.rq()).toBeUndefined();
  });

  it('a review step of another turn, or a requested one, never lands on this turn', async () => {
    const t = await setup();
    const raw = t.agent as unknown as { emit(sid: string, turnId: string | undefined, type: string, data: Record<string, unknown>): void };
    raw.emit(t.sid, undefined, 'event.auto_review', { turn_id: 'turn_other', task_id: 'task_X', state: 'reviewing', round: 1, answer: 'provisional' });
    await t.flush(100);
    expect(t.blocks().some((b) => b.k === 'review')).toBe(false);
  });
});

describe('a review a person asked for', () => {
  it('is the session\'s, never a turn row', async () => {
    const t = await setup();
    const before = t.blocks().length;
    t.agent.requestedReview(t.sid, reqStep);
    await t.flush(100);
    expect(t.blocks()).toHaveLength(before);
    expect(t.rq()?.review.turnId).toBe('review:req_1');
    expect(typeof t.rq()?.since).toBe('number');
  });

  it('Stop sends the cancel of its task once, says stopping on the 200, and the report ends it', async () => {
    const t = await setup();
    t.agent.requestedReview(t.sid, reqStep);
    await t.flush(100);
    const first = t.eng.stopRequestedReview('task_R1');
    expect(t.rq()?.stop).toBe('sending');
    expect(await t.eng.stopRequestedReview('task_R1')).toEqual({ k: 'refused', code: 'not_running' });
    await t.flush(100);
    expect(await first).toEqual({ k: 'done' });
    expect(t.rq()?.stop).toBe('sent');
    expect(t.calls('cancelTask')).toEqual([[t.sid, 'task_R1']]);
    // A later step of the same review keeps what the Stop came to.
    t.agent.requestedReview(t.sid, { ...reqStep, round: 2 });
    await t.flush(100);
    expect(t.rq()?.stop).toBe('sent');
    t.agent.requestedReview(t.sid, reqDone);
    await t.flush(100);
    expect(t.rq()?.review.state).toBe('done');
    expect(t.rq()?.stop).toBeUndefined();
  });

  it('refuses a Stop of a task that is not the one shown running', async () => {
    const t = await setup();
    t.agent.requestedReview(t.sid, reqStep);
    await t.flush(100);
    expect(await t.eng.stopRequestedReview('task_other')).toEqual({ k: 'refused', code: 'not_running' });
    expect(t.calls('cancelTask')).toEqual([]);
  });

  it('a lost answer is unknown, never a second cancel; Check again only reads, and a report ends the wait', async () => {
    const t = await setup();
    t.agent.requestedReview(t.sid, reqStep);
    await t.flush(100);
    t.agent.cancelTaskLost = true;
    const out = t.eng.stopRequestedReview('task_R1');
    await t.flush(100);
    expect(await out).toEqual({ k: 'unknown' });
    expect(t.rq()?.stop).toBe('unknown');
    expect(await t.eng.stopRequestedReview('task_R1')).toEqual({ k: 'refused', code: 'not_running' });
    // No report yet: Check again changes nothing.
    await t.eng.checkRequestedReview();
    expect(t.rq()?.stop).toBe('unknown');
    // The report is kept by the agent (its frame never reached this page): Check again reads it.
    (t.agent as unknown as { reports: Map<string, unknown[]> }).reports.set(t.sid, [reqDone]);
    await t.eng.checkRequestedReview();
    expect(t.rq()?.review.state).toBe('done');
    expect(t.rq()?.stop).toBeUndefined();
    expect(t.calls('cancelTask')).toHaveLength(1);
    expect(t.calls('reviewReports')).toEqual([[t.sid, 'review:req_1'], [t.sid, 'review:req_1']]);
  });

  it('an older frame never replaces the newer review shown', async () => {
    const t = await setup();
    t.agent.requestedReview(t.sid, reqStep);
    await t.flush(100);
    t.agent.requestedReview(t.sid, reqDone);
    await t.flush(100);
    // The same review's step again after its report: the report stays.
    t.agent.requestedReview(t.sid, reqStep);
    await t.flush(100);
    expect(t.rq()?.review.state).toBe('done');
  });
});

describe("the session's review reports", () => {
  it('reads them newest first, and refuses an answer that is not the contract\'s', async () => {
    const t = await setup();
    expect(await t.eng.readReviewReports()).toEqual({ ok: true, reports: [] });
    t.agent.requestedReview(t.sid, reqStep);
    t.agent.requestedReview(t.sid, reqDone);
    t.agent.requestedReview(t.sid, { ...reqDone, turn_id: 'review:req_2', task_id: 'task_R2', ended_at: '2026-12-16T12:30:00Z' });
    await t.flush(100);
    const r = await t.eng.readReviewReports();
    expect(r.ok === true && r.reports.map((x) => x.turnId)).toEqual(['review:req_2', 'review:req_1']);
    expect(t.calls('reviewReports').at(-1)).toEqual([t.sid, undefined]);
    (t.agent as unknown as { reports: Map<string, unknown[]> }).reports.set(t.sid, [{ ...reqDone, status: 'nonsense' }]);
    expect(await t.eng.readReviewReports()).toEqual({ ok: false, error: null });
  });
});

describe('a requested review, kept honest', () => {
  type Raw = { emit(sid: string, turnId: string | undefined, type: string, data: Record<string, unknown>): void };
  it('a 200 that is not the agent\'s acknowledgement leaves the Stop unknown (Check again), never "stopping"', async () => {
    const t = await setup();
    t.agent.requestedReview(t.sid, reqStep);
    await t.flush(100);
    t.agent.cancelTaskBody = {};
    expect(await t.eng.stopRequestedReview('task_R1')).toEqual({ k: 'unknown' });
    expect(t.rq()?.stop).toBe('unknown');
  });

  it('a frame naming the same review under another task changes nothing', async () => {
    const t = await setup();
    t.agent.requestedReview(t.sid, reqStep);
    await t.flush(100);
    t.agent.requestedReview(t.sid, { ...reqDone, task_id: 'task_R9' });
    await t.flush(100);
    expect(t.rq()?.review.state).toBe('reviewing');
    expect(t.rq()?.review.taskId).toBe('task_R1');
  });

  it('a finished requested report leaves the conversation once a later turn starts', async () => {
    const t = await setup();
    t.agent.requestedReview(t.sid, reqDone);
    await t.flush(100);
    expect(t.rq()?.review.state).toBe('done');
    t.eng.send('Next thing');
    await t.flush(2000);
    expect(t.rq()).toBeUndefined();
  });

  it("the findings it sent to the agent are the review's message, never the person's; an untagged message otherwise is", async () => {
    const t = await setup();
    const raw = t.agent as unknown as Raw;
    t.agent.requestedReview(t.sid, { ...reqDone, status: 'findings_open', reason: undefined, counts: { ...zero, open: 1 }, fix_sent: true, effects_may_have_occurred: true,
      findings: [{ id: 'F1.1', round: 1, severity: 'high', status: 'open' }] });
    await t.flush(100);
    raw.emit(t.sid, 'turn_fix', 'event.user_echo', { text: 'REVIEW FINDINGS: the build fails', turn_id: 'turn_fix' });
    raw.emit(t.sid, 'turn_fix', 'event.stream_chunk', { text: 'Fixed what the review found.' });
    await t.flush(100);
    const bs = t.blocks();
    expect(JSON.stringify(bs)).not.toContain('REVIEW FINDINGS');
    expect(bs.some((b) => b.k === 'notice' && b.label === 'ask.reviewFix')).toBe(true);
    raw.emit(t.sid, 'turn_tui', 'event.user_echo', { text: 'typed in another client', turn_id: 'turn_tui' });
    raw.emit(t.sid, 'turn_tui', 'event.stream_chunk', { text: 'Sure.' });
    await t.flush(100);
    expect(t.blocks().some((b) => b.k === 'user' && b.msg.text === 'typed in another client')).toBe(true);
  });

  it('an echo that says the review machinery wrote it is never the person\'s', async () => {
    const t = await setup();
    const raw = t.agent as unknown as Raw;
    raw.emit(t.sid, 'turn_fix', 'event.user_echo', { text: 'REVIEW FINDINGS: x', turn_id: 'turn_fix', provenance: 'auto_review' });
    raw.emit(t.sid, 'turn_fix', 'event.stream_chunk', { text: 'Ok.' });
    await t.flush(100);
    expect(JSON.stringify(t.blocks())).not.toContain('REVIEW FINDINGS');
  });
});

describe("a turn's own review whose end was not seen", () => {
  const ownStep = { task_id: 'task_A', state: 'reviewing', round: 1, answer: 'provisional' };
  it('reads its report back when the turn ends', async () => {
    const t = await setup([[{ k: 'text', text: 'Done.' }, { k: 'review', data: ownStep }, { k: 'hold' }]]);
    const rv = () => t.blocks().find((b): b is Extract<C.Block, { k: 'review' }> => b.k === 'review');
    const turnId = rv()!.review.turnId;
    // The agent kept the report, but its frame never reached this page; then the turn ends.
    t.agent.keepReport(t.sid, { turn_id: turnId, task_id: 'task_A', state: 'done', round: 1, answer: 'final', status: 'interrupted', reason: 'auto_review_interrupted', counts: zero, spent, ended_at: '2026-12-16T12:00:00Z' });
    t.eng.stop();
    await t.flush(2000);
    const got = t.blocks().filter((b): b is Extract<C.Block, { k: 'review' }> => b.k === 'review' && b.review.turnId === turnId);
    expect(got.map((b) => [b.review.state, b.lost])).toEqual([['done', undefined]]);
    expect(t.calls('reviewReports').some((c) => c[1] === turnId)).toBe(true);
  });

  it('without a report it says its end could not be read, never that it still runs', async () => {
    const t = await setup([[{ k: 'text', text: 'Done.' }, { k: 'review', data: ownStep }]]);
    await t.flush(500);
    const rv = t.blocks().find((b): b is Extract<C.Block, { k: 'review' }> => b.k === 'review');
    expect(rv?.lost).toBe(true);
    expect(t.blocks().some((b) => b.k === 'reply' && b.underReview)).toBe(false);
  });
});

describe('a correction whose frames come after the turn was read as ended', () => {
  it('still splits the first answer from the revised one, and never shows the review as running', async () => {
    const t = await setup([[{ k: 'text', text: 'FIRST.' }]]);
    const raw = t.agent as unknown as { emit(sid: string, turnId: string | undefined, type: string, data: Record<string, unknown>): void };
    const turnId = (t.eng.getSnapshot() as unknown as { conv: C.Conv }).conv.turns.at(-1)!.s.turnId!;
    raw.emit(t.sid, turnId, 'event.auto_review', { turn_id: turnId, task_id: 'task_A', state: 'correcting', round: 1, answer: 'provisional' });
    await t.flush(50);
    expect(t.blocks().some((b) => b.k === 'review')).toBe(false);
    raw.emit(t.sid, turnId, 'event.stream_chunk', { text: 'SECOND.' });
    raw.emit(t.sid, turnId, 'event.auto_review', { turn_id: turnId, task_id: 'task_A', state: 'done', round: 1, answer: 'final', status: 'clean', answer_revised: true, corrections: 1,
      effects_may_have_occurred: true, counts: { ...zero, fixed: 1 }, findings: [{ id: 'F1.1', round: 1, severity: 'high', status: 'fixed' }], spent, ended_at: '2026-12-16T12:00:00Z' });
    await t.flush(100);
    const bs = t.blocks();
    expect(bs.filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply').map((b) => b.text)).toEqual(['SECOND.']);
    expect(JSON.stringify(bs)).toContain('FIRST.');
  });
});

