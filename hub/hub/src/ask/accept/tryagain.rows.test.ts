// "Try again" on a chat that could not be read (the dock's band calls eng.open()). A press sends nothing, so it never adds a message:
// the conversation outlives the opening, and a press on a chat whose record still says "sending" added one more empty
// "You ... May have gone through" each time. And the line above the chat says what is known: an agent that answers 404 for the one
// conversation was reached, so the line speaks of the chat, not of the agent.
import { afterEach, describe, expect, it } from 'vitest';
import * as C from '../conv';
import type { AskEngine } from '../engine';
import { computerOf, reachLine, reachOf } from '../source';
import strings from '../strings.en.json';
import { posts, users, world, type World } from './env';

let w: World | null = null;
afterEach(() => { w?.dispose(); w = null; });

type Calls = Record<string, (...a: unknown[]) => unknown>;
type Held = { rec: { ph: string; t: string | null }; save: () => void };
const READS = ['state', 'turnByKey', 'transcript', 'commandGet'];
const text = (t: string) => [{ k: 'text' as const, text: t }];
/** The messages this page holds itself (beside the saved chat, which it reads), by text: '' for one without. */
const shown = (e: AskEngine): string[] => users(e.getSnapshot(), C).map((u: C.UserMsg) => u.text);
const line = (e: AskEngine): string => { const l = reachLine(e.getSnapshot(), 'atlas'); return l && l.k === 'line' ? l.text : ''; };
const say = (key: 'ask.unreachable' | 'ask.goneOrUnreachable'): string => strings[key].replace('{{computer}}', 'atlas');

/** Every read of the session fails with `error`; the returned function ends that. */
function failing(error: unknown): () => void {
  const agent = w!.agent as unknown as Calls;
  const before = READS.filter((n) => typeof agent[n] === 'function').map((n) => [n, agent[n]!] as const);
  for (const [n] of before) agent[n] = () => Promise.reject(error);
  return () => { for (const [n, f] of before) agent[n] = f; };
}
const NOT_FOUND = { status: 404, code: 'session_not_found' };
const NO_ANSWER = { status: 0, kind: 'unreachable', code: 'NETWORK' };

/** A chat with one finished turn whose record still says that its message is being sent, with no request stored for it. */
async function chat(): Promise<AskEngine> {
  w = world({ script: [text('First.'), text('Second.')] });
  const eng = await w.dock();
  eng.send('One');
  await w.flush(2500);
  const held = eng as unknown as Held;
  held.rec.ph = 'sending';
  held.rec.t = null;
  held.save();
  expect(shown(eng)).toEqual(['One']);
  return eng;
}
async function tryAgain(eng: AskEngine, ms = 900): Promise<void> { eng.open(); await w!.flush(ms); }

describe('Try again on a chat that cannot be read', () => {
  it.each([['this conversation is not there', NOT_FOUND], ['no answer', NO_ANSWER]])('%s: three presses add no message and send nothing', async (_name, error) => {
    const eng = await chat();
    const sent = posts(w!.agent, 'turn').length + posts(w!.agent, 'create').length;
    const back = failing(error);
    for (let n = 1; n <= 3; n++) {
      await tryAgain(eng);
      expect(eng.getSnapshot().band?.k).toBe('unreachable');
      expect(shown(eng), `after press ${n}`).toEqual(['One']);
    }
    back();
    await tryAgain(eng, 2500);
    expect(eng.getSnapshot().band).toBeNull();
    expect(shown(eng)).toEqual(['One']);
    expect(posts(w!.agent, 'turn').length + posts(w!.agent, 'create').length).toBe(sent);
  });

  it('a page that has no row of its own for that message shows one at most, and none once the agent says what became of it', async () => {
    const first = await chat();
    const sid = first.record!.s as string;
    first.end();
    await w!.flush(300);
    const eng = w!.pinned(sid, 'B');
    // Only the read by the message's key fails: the chat itself is there.
    const agent = w!.agent as unknown as Calls;
    const byKey = agent.turnByKey!;
    agent.turnByKey = () => Promise.reject({ status: 500 });
    for (let n = 1; n <= 3; n++) {
      await tryAgain(eng, 2000);
      expect(users(eng.getSnapshot(), C).filter((u: C.UserMsg) => u.state === 'unknown').length, `after press ${n}`).toBeLessThanOrEqual(1);
    }
    agent.turnByKey = byKey;
    await tryAgain(eng, 2500);
    expect(shown(eng)).not.toContain('');
    expect(eng.getSnapshot().conv.saved?.closed.flatMap((b) => (b.k === 'user' ? [b.msg.text] : []))).toEqual(['One']);
  });
});

describe('the line above a chat that cannot be read', () => {
  it('the agent answers, but not for this conversation: it says so of the chat, and blames neither the agent nor the computer', async () => {
    const eng = await chat();
    const back = failing(NOT_FOUND);
    await tryAgain(eng);
    expect(line(eng)).toBe(say('ask.goneOrUnreachable'));
    expect(reachOf(eng.getSnapshot())).toBe('missing');
    expect(computerOf(eng.getSnapshot())).toEqual({ computer: { k: 'unreachable', chat: true } });
    back();
    await tryAgain(eng, 2500);
    expect(line(eng)).toBe('');
  });
  it('no answer at all: it says that the agent cannot be reached', async () => {
    const eng = await chat();
    failing(NO_ANSWER);
    await tryAgain(eng);
    expect(line(eng)).toBe(say('ask.unreachable'));
    expect(reachOf(eng.getSnapshot())).toBe('unreachable');
    expect(computerOf(eng.getSnapshot())).toEqual({ computer: { k: 'unreachable' } });
  });
});
