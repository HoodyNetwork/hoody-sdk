// A page's text over a first message that was not sent. That conversation never began, so it already is the new one the
// page's text asks for: the text goes below the unsent message, which keeps its words and can still be sent. How the dock draws both:
// dock.sameEngine.test.tsx (web) and unsentFirst.term.test.tsx (terminal).
import { beforeEach, describe, expect, it } from 'vitest';
import * as C from './conv';
import { AskEngine, resetSignHoldsForTests, type Slot, type StartOutcome, type StoreIO } from './engine';
import { FakeAgent, manualClock } from './fake';
import type { AskStore } from './logic';

beforeEach(() => { resetSignHoldsForTests(); });

const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: '64f0ada00000000000000001', project: 'p1', computer: 'c1', realm: REALM, name: 'atlas' };
const UNSENT = 'a long request, typed by hand';
type Refusing = { o: { createRefuse?: { status: number; code: string } }; lost: { refuse?: boolean } };

async function setup(first: string | null) {
  const clock = manualClock();
  let st: AskStore = { v: 1, a: {} };
  const store: StoreIO = { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
  const agent = new FakeAgent({ account: slot.account, pace: 10, realms: [REALM], script: [[{ k: 'text', text: 'ok' }], [{ k: 'text', text: 'ok' }], [{ k: 'text', text: 'ok' }]] }, clock);
  const eng = new AskEngine(slot, agent, store, clock);
  const flush = async (ms: number) => { for (let left = ms; left >= 0; left -= 10) { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } clock.run(10); } };
  /** The next create is refused: its message was not sent. */
  const refuseNext = () => { const a = agent as unknown as Refusing; a.o.createRefuse = { status: 400, code: 'bad_request' }; a.lost.refuse = false; };
  const start = (text: string): StartOutcome[] => { const told: StartOutcome[] = []; eng.queueStart(text, (o) => told.push(o)); return told; };
  const rows = () => C.blocks({ ...eng.getSnapshot().conv, saved: undefined }, 0).flatMap((b) => (b.k === 'user' ? [[b.msg.text, b.msg.state]] : []));
  /** What the person reads from top to bottom: each message's words, and `answer` for each answered turn. */
  const drawn = () => C.blocks({ ...eng.getSnapshot().conv, saved: undefined }, 0).flatMap((b) => (b.k === 'user' ? [b.msg.text] : b.k === 'reply' && b.final ? ['answer'] : []));
  const sessions = () => agent.log.filter((x) => x[0] === 'turn').map((x) => (x[1] as unknown[])[0]);
  const sent = () => agent.log.filter((x) => x[0] === 'turn').map((x) => (x[1] as unknown[])[1]);
  eng.open();
  await flush(50);
  if (first !== null) {
    refuseNext();
    eng.send(first);
    await flush(2000);
    expect(rows()).toEqual([[first, 'notSent']]);
  }
  return { eng, flush, refuseNext, start, rows, drawn, sessions, sent };
}

describe('a page\'s text over a first message that was not sent', () => {
  it('a start is sent as the first message of the chat; the unsent one stays above it, and can be sent there', async () => {
    const t = await setup(UNSENT);
    const told = t.start('What is running?');
    await t.flush(3000);
    expect(told).toEqual(['sent']);
    expect(t.sent()).toEqual(['What is running?']);
    expect(t.drawn()).toEqual([UNSENT, 'What is running?', 'answer']);
    expect(t.rows()[0]).toEqual([UNSENT, 'notSent']);
    const sid = t.eng.record!.s;
    expect(sid).toBeTruthy();
    const row = Object.values(t.eng.getSnapshot().conv.users).find((u) => u.text === UNSENT)!;
    t.eng.resend(row.id);
    await t.flush(3000);
    // The same chat takes it, and it reads where it was answered: below what was asked before it.
    expect(t.sent()).toEqual(['What is running?', UNSENT]);
    expect(t.eng.record!.s).toBe(sid);
    expect(t.sessions()).toEqual([sid, sid]);
    expect(t.drawn()).toEqual(['What is running?', 'answer', UNSENT, 'answer']);
    expect(t.rows()).not.toContainEqual([UNSENT, 'notSent']);
  });

  it('two starts right after each other: each has its own chat, and the unsent message goes along to the one shown', async () => {
    const t = await setup(UNSENT);
    const first = t.start('What is running?');
    await t.flush(20);
    const second = t.start('Back up my files');
    await t.flush(5000);
    expect(first.at(-1)).not.toBe('notSent');
    expect(second).toEqual(['sent']);
    expect(t.sent()).toEqual(['What is running?', 'Back up my files']);
    expect(new Set(t.sessions()).size).toBe(2);
    expect(t.eng.record!.s).toBe(t.sessions()[1]);
    expect(t.drawn()).toEqual([UNSENT, 'Back up my files', 'answer']);
    expect(t.rows()[0]).toEqual([UNSENT, 'notSent']);
  });

  it('two starts in the same moment: the second is told that it was not sent, and nothing is lost', async () => {
    const t = await setup(UNSENT);
    const first = t.start('What is running?');
    const second = t.start('Back up my files');
    await t.flush(5000);
    const [a, b] = [first.at(-1), second.at(-1)];
    expect([a, b]).toContain('sent');
    expect(t.rows()).toContainEqual([UNSENT, 'notSent']);
    // A page told "not sent" keeps its text; one that was sent stands in a chat of its own.
    expect(t.sent()).toEqual([...(a === 'notSent' ? [] : ['What is running?']), ...(b === 'notSent' ? [] : ['Back up my files'])]);
  });

  it('a prefill: the unsent message stays, no new conversation is owed any more, and Send sends the prefill', async () => {
    const t = await setup(UNSENT);
    t.eng.wantFresh();
    await t.flush(500);
    expect(t.eng.owesFresh()).toBe(false);
    expect(t.rows()).toEqual([[UNSENT, 'notSent']]);
    expect(t.eng.send('Schedule a backup')).toBe(true);
    await t.flush(3000);
    expect(t.sent()).toEqual(['Schedule a backup']);
    expect(t.rows()).toContainEqual([UNSENT, 'notSent']);
  });

  it('a start that is not sent itself says so; pressed again it stands once, and the older unsent message is still there', async () => {
    const t = await setup(UNSENT);
    t.refuseNext();
    const first = t.start('What is running?');
    await t.flush(2000);
    expect(first).toEqual(['notSent']);
    expect(t.rows()).toEqual([[UNSENT, 'notSent'], ['What is running?', 'notSent']]);
    t.refuseNext();
    const second = t.start('What is running?');
    await t.flush(2000);
    expect(second).toEqual(['notSent']);
    expect(t.rows()).toEqual([[UNSENT, 'notSent'], ['What is running?', 'notSent']]);
    const third = t.start('What is running?');
    await t.flush(3000);
    expect(third).toEqual(['sent']);
    expect(t.sent()).toEqual(['What is running?']);
    expect(t.rows().filter(([text]) => text === 'What is running?')).toHaveLength(1);
    expect(t.rows()).toContainEqual([UNSENT, 'notSent']);
  });

  it('an unsent message of a chat that did begin does not hold the page\'s text in it: a new conversation is made', async () => {
    const t = await setup(null);
    t.eng.send('Tidy the folder');
    await t.flush(3000);
    const began = t.eng.record!.s;
    expect(began).toBeTruthy();
    const told = t.start('What is running?');
    await t.flush(3000);
    expect(told).toEqual(['sent']);
    expect(t.eng.record!.s).not.toBe(began);
    expect(t.rows().map(([text]) => text)).toEqual(['What is running?']);
  });
});
