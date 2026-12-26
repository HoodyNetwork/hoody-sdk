// The one question to the agent's decision model: what the request holds, and that only an answer to exactly these questions counts.
import { beforeEach, describe, expect, it } from 'vitest';
import { AGENT, boot, calls, isVersionRead, onFetch, TARGET, withGateway } from '../test/env';
import { DECIDE_MODEL, decideApi, decisionOf, type DecideBody } from './decide';

const BODY: DecideBody = {
  state: { title: 'Build the page' },
  questions: { activity: { type: 'choice', instructions: 'Which?', criteria: { a: null, b: null } }, time: { type: 'score', instructions: 'How long?', criteria: ['short', 'mid', 'long'] } },
};
const ANSWER = {
  answers: {
    activity: { type: 'choice', choice: 'a', confidence: 0.9, probabilities: { a: 0.9, b: 0.1 } },
    time: { type: 'score', score: 1.2, confidence: 0.7, probabilities: { 0: 0.1, 1: 0.6, 2: 0.3 } },
  },
  usage: { input_tokens: 900, output_tokens: 12 },
};
const asked = () => calls.filter((c) => !isVersionRead(c));

beforeEach(() => boot());

describe('the request', () => {
  it('goes once to the computer\'s agent, always with Hoody\'s own model, and holds nothing but the state and the questions', async () => {
    onFetch(withGateway(() => ({ status: 200, body: ANSWER })));
    const r = await decideApi(TARGET).decide(BODY);
    expect(r.ok && decisionOf(r.body, BODY.questions)?.answers.activity).toEqual({ type: 'choice', choice: 'a', confidence: 0.9 });
    expect(asked()).toHaveLength(1);
    const c = asked()[0]!;
    expect([c.method, c.url]).toEqual(['POST', `${AGENT}/jev/decide`]);
    expect(c.body).toEqual({ ...BODY, model: DECIDE_MODEL, timeout_ms: 10_000 });
    expect(DECIDE_MODEL).toBe('hoody-ai/hoody-decide');
  });
  it('a limit comes back as a refusal with its wait, and is not sent again', async () => {
    onFetch(withGateway(() => ({ status: 429, headers: { 'retry-after': '120' }, body: { error: 'rate_limited' } })));
    const r = await decideApi(TARGET).decide(BODY);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.err.retryAfter).toBe(120);
    expect(asked()).toHaveLength(1);
  });
});

describe('the answer', () => {
  it('is read with its shares and its tokens', () => {
    expect(decisionOf(ANSWER, BODY.questions)).toEqual({
      answers: { activity: { type: 'choice', choice: 'a', confidence: 0.9 }, time: { type: 'score', score: 1.2, confidence: 0.7, levels: [0.1, 0.6, 0.3] } },
      tokens: { input: 900, output: 12 },
    });
  });
  it('counts only when it answers each question, with a label that was offered, and does not contradict itself', () => {
    const but = (activity: unknown, time: unknown = ANSWER.answers.time): unknown => ({ answers: { activity, time } });
    const a = ANSWER.answers.activity;
    for (const raw of [
      null, {}, { answers: {} }, { answers: { activity: a } },
      but({ ...a, choice: 'c' }), but({ ...a, confidence: 2 }), but({ ...a, type: 'score' }), but({ ...a, probabilities: { a: 0.2, b: 0.8 } }), but({ ...a, probabilities: { a: 0.9, x: 0.1 } }),
      but(a, { ...ANSWER.answers.time, probabilities: { 0: 0.5 } }), but(a, { ...ANSWER.answers.time, score: 7 }),
    ]) expect(decisionOf(raw, BODY.questions), JSON.stringify(raw)).toBeNull();
    expect(decisionOf(but({ choice: 'b', confidence: 0.5 }), BODY.questions)?.answers.activity).toEqual({ type: 'choice', choice: 'b', confidence: 0.5 });
  });
});
