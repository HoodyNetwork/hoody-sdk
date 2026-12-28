// A chat opened on the AI page while the agent answers 404 for its saved history and the session itself is there (after the agent's first
// sign-in, until the next turn is saved). A browser copy of the chat stands in for the history, and a message goes into the SAME chat.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetApproversForTests } from '@kit/agent/approver-live';
import type * as Cache from './transcriptCache';
import { engineActive, type ActiveDeps } from './active';
import type { AskEngine } from './engine';
import { HANDLE, REALM, slot, world, type World } from './accept/env';

const cache = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('./transcriptCache', async (orig) => ({ ...(await orig<typeof Cache>()), readCached: cache.read }));

let w: World | null = null;
beforeEach(() => { resetApproversForTests(); });
afterEach(() => { w?.dispose(); w = null; resetApproversForTests(); });

const deps = (): ActiveDeps => ({
  approvers: { state: () => ({ phase: 'held' }), subscribe: () => () => undefined } as any,
  leases: { track: () => ({ set: () => undefined, close: () => undefined }), state: () => ({ phase: 'held' }), subscribe: () => () => undefined } as any,
  pending: () => [], onPending: () => () => undefined,
  set: (fn, ms) => setTimeout(fn, ms), clear: (id) => { clearTimeout(id as any); }, decode: () => new Uint8Array(), waitMs: 1000,
});
/** The engine's own rhythm for a chat it has a record of (the history and the session, 1 s to 60 s apart): 39 in ten minutes. */
const ASKED_AT_MOST = 45;
const NONE = { status: 404, code: 'not_found', message: 'session transcript not found' };
const count = (m: string): number => w!.agent.log.filter((x: any) => x[0] === m).length;
const turns = (): string[][] => w!.agent.log.filter((x: any) => x[0] === 'turn').map((x: any) => [String(x[1][0]), String(x[1][1])]);
const copyOf = (sid: string) => ({ blocks: [], at: 1234, transcript: {
  session_id: sid, after_turn: 0, turns_total: 1, turns_returned: 1, turn_boundaries: [1],
  messages: [{ role: 'user', blocks: [{ kind: 'text', text: 'First words' }] }, { role: 'assistant', blocks: [{ kind: 'text', text: 'First answer.' }] }],
} });

/** A chat with one finished answer, made here (`mine`) or from outside, so that this browser has no record of it. */
async function chat(mine: boolean, second: { k: 'text'; text: string }[] | [{ k: 'text'; text: string }, { k: 'hold' }] = [{ k: 'text', text: 'Second answer.' }]): Promise<string> {
  w = world({ script: [[{ k: 'text' as const, text: 'First answer.' }], second] });
  if (mine) {
    const dock = await w.dock();
    expect(dock.send('First words')).toBe(true);
    await w.flush(2500);
    const sid = dock.record?.s as string;
    dock.end();
    return sid;
  }
  const made = (await (w.agent as any).create({ realm: REALM, computer: slot.computer }, 'k-outside', REALM)) as { session_id: string };
  await (w.agent as any).turn(made.session_id, 'First words', 'k-turn');
  await w.flush(2500);
  return made.session_id;
}
async function opened(sid: string, copy: boolean | 'late'): Promise<{ eng: AskEngine; src: ReturnType<typeof engineActive> }> {
  if (copy !== 'late') cache.read.mockResolvedValue(copy ? copyOf(sid) : null);
  const eng = w!.pinned(sid);
  eng.open();
  const src = engineActive({ current: () => eng, release: () => undefined, copied: () => { eng.knownSaid(); } }, { computer: HANDLE, realm: REALM, sid }, () => ({ computer: 'atlas', realm: 'Personal' }), deps());
  src.subscribe(() => { src.snapshot(); }); // as the page does: it draws at every change
  await w!.flush(900);
  return { eng, src };
}
/** The agent's record as the agent itself answers it: with the ids of its ended turns, and which of them it holds as saved. */
function naming(): (sid: string) => Promise<any> {
  const agent = w!.agent as any, plain = agent.transcript.bind(agent);
  return async (sid) => {
    const body = await plain(sid), ended = agent.ss.get(sid).turns.filter((t: any) => t.state !== 'running').reverse().slice(0, body.turn_boundaries.length);
    return { ...body, turn_boundary_ids: ended.map((t: any) => t.id), saved_turns: Object.fromEntries(ended.map((t: any) => [t.id, 1765856000000000])) };
  };
}
/** The messages and the answers on the page, in their order. */
const words = (src: ReturnType<typeof engineActive>): string[] => src.snapshot().blocks.flatMap((b: any) => (b.k === 'user' || b.k === 'reply' ? [b.text] : []));

describe('the AI page, only the saved history answers 404', () => {
  for (const mine of [true, false]) {
    it(`a chat ${mine ? 'made in this browser' : 'this browser has no record of'}, with a kept copy: the copy is shown as a copy, and a message goes into the same chat`, async () => {
      const sid = await chat(mine);
      (w!.agent as any).transcript = () => Promise.reject(NONE);
      const { eng, src } = await opened(sid, true);
      const s = src.snapshot();
      expect(s.facts.reach).toBe('ok');
      expect(s.saved).toEqual({ at: 1234 });
      expect(words(src)).toEqual(['First words', 'First answer.']);
      expect(src.can('send')).toEqual({ ok: true });
      expect(eng.send('Go on')).toBe(true);
      await w!.flush(2500);
      expect(turns().at(-1)).toEqual([sid, 'Go on']);
      src.release();
    });
  }

  for (const named of [true, false]) it(`the copy stays above what is said meanwhile, and goes for good once the saved history is read${named ? '' : ' (an agent that names no turns: what was said meanwhile stands twice, a known gap)'}`, async () => {
    const sid = await chat(false), real = named ? naming() : (w!.agent as any).transcript.bind(w!.agent);
    (w!.agent as any).transcript = () => Promise.reject(NONE);
    const { eng, src } = await opened(sid, true);
    expect(eng.send('Go on')).toBe(true);
    await w!.flush(200);
    expect(words(src).slice(0, 3)).toEqual(['First words', 'First answer.', 'Go on']);
    expect(src.snapshot().facts.state).not.toBe('loading');
    await w!.flush(3000);
    expect(words(src).slice(0, 3), 'the answer is there, the history still is not').toEqual(['First words', 'First answer.', 'Go on']);
    expect(src.snapshot().saved).toEqual({ at: 1234 });
    (w!.agent as any).transcript = real;
    await w!.flush(65_000);
    expect(src.snapshot().saved).toBeUndefined();
    const all = ['First words', 'First answer.', 'Go on', 'Second answer.'];
    expect(words(src)).toEqual(named ? all : [...all, 'Go on', 'Second answer.']);
    src.release();
  });

  it('opened while an answer runs that the copy already holds in part: no message twice; the copy gives way, and the older messages come back with the saved history (a known gap)', async () => {
    const sid = await chat(false, [{ k: 'text', text: 'Half an' }, { k: 'hold' }]), agent = w!.agent as any, real = naming();
    await agent.turn(sid, 'Go on', 'k-turn-2');
    await w!.flush(300);
    agent.transcript = () => Promise.reject(NONE);
    const copy = copyOf(sid), more = [{ role: 'user', blocks: [{ kind: 'text', text: 'Go on' }] }, { role: 'assistant', blocks: [{ kind: 'text', text: 'Half an' }] }];
    cache.read.mockResolvedValue({ ...copy, transcript: { ...copy.transcript, messages: [...copy.transcript.messages, ...more] } });
    const { src } = await opened(sid, 'late');
    const twice: string[] = [];
    src.subscribe(() => { const all = words(src); twice.push(...all.filter((x, i) => all.indexOf(x) !== i)); });
    await w!.flush(3000);
    expect(src.snapshot().saved).toBeUndefined();
    expect(words(src)).not.toContain('First words');
    agent.transcript = real;
    await w!.flush(65_000);
    for (const x of ['First words', 'First answer.', 'Go on']) expect(words(src).filter((y) => y === x), x).toHaveLength(1);
    expect(twice).toEqual([]);
    src.release();
  });

  it('the copy is read only after the page had closed the chat as gone: the chat is asked for again, once, and goes on', async () => {
    const sid = await chat(false);
    (w!.agent as any).transcript = () => Promise.reject(NONE);
    let give: (v: unknown) => void = () => undefined;
    cache.read.mockReturnValue(new Promise((r) => { give = r; }));
    const { eng, src } = await opened(sid, 'late');
    expect(src.snapshot().facts.reach).toBe('missing');
    const opens = vi.spyOn(eng, 'open');
    give(copyOf(sid));
    await w!.flush(900);
    expect(opens).toHaveBeenCalledTimes(1);
    expect(words(src)).toEqual(['First words', 'First answer.']);
    expect(src.can('send')).toEqual({ ok: true });
    src.release();
  });

  it('the session is gone as well: the copy stays readable, the page says so, nothing can be sent, and it is not asked for over and over', async () => {
    const sid = await chat(false);
    let asked = 0;
    const none = () => { asked += 1; return Promise.reject(NONE); };
    Object.assign(w!.agent as any, { transcript: none, state: none });
    const { src } = await opened(sid, true);
    expect(src.snapshot().facts.reach).toBe('missing');
    expect(words(src).slice(-2)).toEqual(['First words', 'First answer.']);
    expect(src.can('send').ok).toBe(false);
    await w!.flush(600_000);
    expect(src.snapshot().facts.reach).toBe('missing');
    expect(asked, 'in ten minutes').toBeLessThan(ASKED_AT_MOST);
    src.release();
  });

  it('control: without a copy (a new Bot nobody has spoken to) the chat waits as before, and its history is not asked for again', async () => {
    const sid = await chat(false);
    let looks = 0;
    (w!.agent as any).transcript = () => { looks += 1; return Promise.reject(NONE); };
    const { eng, src } = await opened(sid, false);
    expect(eng.getSnapshot().blocked).toMatchObject({ key: 'ask.goneOrUnreachable' });
    await w!.flush(70_000);
    expect(looks).toBe(1);
    expect(count('state')).toBe(0);
    src.release();
  });
});
