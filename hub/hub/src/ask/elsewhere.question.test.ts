// Vitest: a question that was already answered (in another tab or app, or by the same person before) is said in one line, as an
// approval is (elsewhere.test.ts): the agent refuses the later answer (409 gate_already_answered, naming the question), so this
// page's answer was not used and its card must not close without a word. The same answer from both is no conflict, and an answer
// still being applied (the same code without details) leaves the card as it was.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest';
import * as C from './conv';
import { AskEngine, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock, scripts } from './fake';
import type { AskStore } from './logic';

const ACCOUNT = '64f0ada00000000000000001';
const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const QUESTION = 'Which port should the dashboard use?';

function memStore(): StoreIO {
  let st: AskStore = { v: 1, a: {} };
  return { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
}
async function asked() {
  const clock = manualClock();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 10, realms: [REALM], script: [scripts.question] }, clock);
  const eng = new AskEngine(slot, agent, memStore(), clock);
  const flush = async (ms = 0) => {
    const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
    await drain();
    for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); }
  };
  eng.open();
  await flush();
  eng.send('Build it');
  await flush(500);
  expect(eng.getSnapshot().gate).toMatchObject({ kind: 'question', question: QUESTION });
  return { agent, eng, flush };
}
/** Another window's answer reaches the agent just before this page's. */
function beatenBy(agent: any, other: string): void {
  const real = agent.answer.bind(agent);
  agent.answer = (sid: string, body: any) => {
    agent.answer = real;
    void real(sid, { ...body, answer: other });
    return real(sid, body);
  };
}
const decided = (eng: AskEngine) => C.blocks(eng.getSnapshot().conv, 0).filter((b) => b.k === 'decided').map((b: any) => b.d);

describe('a question answered elsewhere first', () => {
  // Its own kind, never an approval's "Decided in another tab or app": the answer taken can be the same person's earlier one.
  it('the card closes with the line that this answer was not used, naming the question and never the answer', async () => {
    const t = await asked();
    beatenBy(t.agent, '3000');
    const sent: string[] = [];
    const real = (t.agent as any).answer.bind(t.agent);
    (t.agent as any).answer = (sid: string, body: any) => { sent.push(body.answer); return real(sid, body); };
    const rid = t.eng.answer('8080')!;
    await t.flush(1000);
    expect(decided(t.eng)).toEqual([{ kind: 'notUsed', tool: '', text: QUESTION, step: expect.any(Number) }]);
    // Never sent a second time by itself.
    await t.flush(5000);
    expect(sent).toEqual(['8080']);
    expect(t.eng.getSnapshot().gate).toBeNull();
    // The caller hears it too (a task's conversation says it beside the box), never only "not applied".
    expect(t.eng.decisionProof(rid)).toBe('elsewhere');
  });
  it('the same answer from both windows is this page\'s answer: its own line', async () => {
    const t = await asked();
    beatenBy(t.agent, '8080');
    t.eng.answer('8080');
    await t.flush(1000);
    expect(decided(t.eng).map((d) => [d.kind, d.answer])).toEqual([['answered', '8080']]);
  });
  it('another answer still being applied (no details): nothing is said and the card stays', async () => {
    const t = await asked();
    (t.agent as any).answer = () => Promise.reject({ status: 409, code: 'gate_already_answered' });
    t.eng.answer('8080');
    await t.flush(50);
    expect(decided(t.eng)).toEqual([]);
    expect(t.eng.getSnapshot().gate).toMatchObject({ kind: 'question' });
  });
});
