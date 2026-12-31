// A message sent into a running turn is saved under the agent's own line ("[Message from the user while you were working, sent …]"), while
// this page holds the words as they were typed. It is the same message: the turn stands once, with or without an automatic review, when
// the page stays, is left and opened again, or is loaded again. Two messages in the same words are two.
import { beforeEach, describe, expect, it } from 'vitest';
import * as C from './conv';
import { Conversations } from './conversation';
import { AskEngine, resetSignHoldsForTests, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock, type Beat } from './fake';
import type { AskStore } from './logic';
import { blocksOf } from './source';

beforeEach(() => { resetSignHoldsForTests(); });

const ACCOUNT = '64f0ada00000000000000001', REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const ASK = 'Make a test page', INTO = 'Make it blue', ANSWER = 'The page is running.';
const zero = { open: 0, fixed: 0, rebutted: 0, not_agreed: 0, unverified: 0, withheld: 0 };
const tool = (command: string): Beat => ({ k: 'tool', name: 'bash', summary: `Run ${command}`, input: { command } });
const reviewing: Beat = { k: 'review', data: { task_id: 'task_A', state: 'reviewing', round: 1, answer: 'provisional', max_rounds: 2 } };
const report: Beat = { k: 'review', data: { task_id: 'task_A', state: 'done', round: 1, answer: 'final', status: 'incomplete', reason: 'auto_review_failed',
  counts: zero, spent: { usd: 0, tokens: 10, wall_ms: 1000 }, ended_at: '2026-12-30T09:46:00Z' } };
const script = (review: boolean): Beat[][] => [[tool('one'), tool('two'), tool('three'), { k: 'text', text: ANSWER }, ...(review ? [reviewing, reviewing, reviewing, report] : [])]];

function setup(review: boolean) {
  let st: AskStore = { v: 1, a: {} };
  const store: StoreIO = { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
  const clock = manualClock();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 100, realms: [REALM], namesTurns: true, saysWho: true, script: script(review) }, clock);
  // (the record is read over a line: its answer comes a little later, and a turn can end in between)
  const read = agent.transcript.bind(agent);
  agent.transcript = ((sid: string) => { const at = read(sid); return new Promise((done) => { clock.set(() => done(at), 60); }); }) as unknown as typeof agent.transcript;
  const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
  const flush = async (ms = 0) => { await drain(); for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); } };
  return { flush, each: async (ms: number, look: () => void) => { for (let left = ms; left > 0; left -= 10) { await flush(10); look(); } }, page: (own: Conversations) => new AskEngine(slot, agent, store, clock, { conversations: own }) };
}
/** As the person sees it: the agent's line is no word of theirs. */
const drawn = (e: AskEngine) => {
  const raw = C.blocks(e.getSnapshot().conv, 0), bs = blocksOf(raw);
  return {
    said: bs.flatMap((b) => (b.k === 'user' ? [b.text] : [])),
    answers: bs.filter((b) => b.k === 'reply' && b.text === ANSWER).length,
    ids: raw.flatMap((b) => (b.k === 'trail' ? b.rows.flatMap((r) => (r.k === 'step' ? [r.step.id] : [])) : [])),
    reviews: bs.filter((b) => b.k === 'review').length,
  };
};

for (const review of [true, false]) describe(review ? 'a reviewed turn' : 'a turn without a review', () => {
  for (const way of ['the page stays', 'left and opened again', 'the page loaded again'] as const) for (const said of [[INTO], [INTO, INTO], [INTO, 'And larger']]) {
    it(`${way}, ${said.length === 1 ? 'one message' : said[0] === said[1] ? 'the same words twice' : 'two messages'} sent into it`, async () => {
      const t = setup(review), own = new Conversations();
      let eng = t.page(own);
      eng.open();
      await t.flush();
      eng.send(ASK);
      await t.flush(120);
      // (the same words while the first still wait: the person says "Send anyway")
      for (const [i, text] of said.entries()) { expect(eng.send(text, said.indexOf(text) < i)).toBe(true); await t.flush(10); }
      await t.flush(200);
      if (way !== 'the page stays') {
        eng.end();
        await t.flush(30);
        eng = t.page(way === 'left and opened again' ? own : new Conversations());
        eng.open();
      }
      await t.flush(20_000);
      const at = drawn(eng);
      expect(at.said).toEqual([ASK, ...said]);
      expect(at.answers).toBe(1);
      expect(at.ids.length).toBeGreaterThanOrEqual(3);
      expect(new Set(at.ids).size).toBe(at.ids.length);
      expect(at.reviews).toBe(review ? 1 : 0);
    });
  }
});

for (const review of [true, false]) for (const wait of [0, 40, 80, 120, 200, 300]) {
  it(`a second page that only watches, opened ${wait} ms after two messages were sent into ${review ? 'a reviewed turn' : 'a turn'}: every step once from the first read after its end`, async () => {
    const t = setup(review), eng = t.page(new Conversations());
    eng.open();
    await t.flush();
    eng.send(ASK);
    await t.flush(120);
    for (const text of [INTO, 'And larger']) { expect(eng.send(text)).toBe(true); await t.flush(10); }
    await t.flush(wait);
    const other = t.page(new Conversations());
    other.open();
    const twice: string[] = [];
    // (from the turn's end until that read the saved part still stands beside it: known, and so before this test)
    await t.flush(4000);
    await t.each(4000, () => {
      const at = drawn(other), ids = at.ids.filter((id, i) => at.ids.indexOf(id) !== i), said = at.said.filter((x, i) => x && at.said.indexOf(x) !== i); // (a message still waiting has no words here yet)
      if (ids.length || said.length || at.answers > 1) twice.push([...ids, ...said, at.answers].join(','));
    });
    expect([...new Set(twice)].join(' / ')).toBe('');
    expect(drawn(other).said.join('\n')).toContain('And larger');
  });
}

for (const review of [true, false]) for (const wait of [20, 60, 100, 150, 200, 250, 300]) {
  it(`${review ? 'a reviewed turn' : 'a turn'} asked here, two messages sent into it from another page, this one left and opened again ${wait} ms later: once, at every moment`, async () => {
    const t = setup(review), own = new Conversations();
    let eng = t.page(own);
    eng.open();
    await t.flush();
    eng.send(ASK);
    await t.flush(60);
    const other = t.page(new Conversations());
    other.open();
    await t.flush(80);
    for (const text of [INTO, 'And larger']) { expect(other.send(text)).toBe(true); await t.flush(10); }
    await t.flush(wait);
    eng.end();
    eng = t.page(own);
    eng.open();
    const twice: string[] = [];
    await t.each(8000, () => {
      const at = drawn(eng), ids = at.ids.filter((id, i) => at.ids.indexOf(id) !== i), said = at.said.filter((x, i) => x && at.said.indexOf(x) !== i);
      if (ids.length || said.length || at.answers > 1) twice.push([...ids, ...said, at.answers].join(','));
    });
    expect([...new Set(twice)].join(' / ')).toBe('');
    expect(drawn(eng).said.join('\n')).toBe([ASK, INTO, 'And larger'].join('\n'));
  });
}
