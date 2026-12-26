// Acceptance: what a start kept for its first message (its choices, its create key, its one repeat for the plan) belongs to that
// conversation only. Every new conversation counts its rows from u1 again, and its u1 must not read what an earlier u1 kept.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetApproversForTests } from '@kit/agent/approver-live';
import type { StartAt, StartOpts } from '@kit/agent/conversationsActive';
import { resetStartersForTests, starterOf, type StartDeps } from '../active';
import * as C from '../conv';
import type { AskEngine } from '../engine';
import * as L from '../logic';
import { ACCOUNT, REALM, settleReal, slot, users, world, type World } from './env';
import { installTryLocks } from './try-locks';

let w: World | null = null;
let restoreLocks: () => void = () => {};
beforeEach(() => { resetApproversForTests(); resetStartersForTests(); restoreLocks = installTryLocks(); });
afterEach(() => { resetStartersForTests(); w?.dispose(); w = null; restoreLocks(); resetApproversForTests(); });

const CAPS = ['turn_idempotency', 'session_state', 'gate_envelope', 'computer_binding', 'approval_policy', 'acp_default'];
const CLAUDE = { claude: { model: '' }, helperGates: true } as L.CreateOpts;
const answers = (n: number) => Array.from({ length: n }, () => [{ k: 'text' as const, text: 'ok' }]);
const wait = async (ms = 2500) => { await w!.flush(ms); await settleReal(5); await w!.flush(200); };
const creates = () => w!.agent.log.filter((x) => x[0] === 'create');
const bodies = () => creates().map((x) => JSON.stringify((x[1] as unknown[])[0]));
const keys = () => creates().map((x) => (x[1] as unknown[])[1]);
const body = (o: L.CreateOpts) => JSON.stringify(L.createBody(REALM, slot.computer, o));
const last = (e: AskEngine) => users(e.getSnapshot(), C).at(-1);

describe('a message typed after New is not made with an earlier start\'s choices', () => {
  const PAGE = { agent: 'workflow', model: 'openai/gpt-5', strict: true, cwd: '/home/user/site', helperGates: true } as L.CreateOpts;
  it('model, agent, folder and Strict of the page\'s start stay with its own chat, however many chats follow', async () => {
    w = world({ script: answers(3) } as any);
    const e = await w.dock();
    e.queueStart('from a page', () => undefined, PAGE);
    await wait();
    expect(e.hasOwnChoices(last(e).id)).toBe(true);
    for (const text of ['typed by hand', 'and once more']) {
      e.newConversation();
      await wait();
      expect(e.send(text)).toBe(true);
      await wait();
      expect(last(e)).toMatchObject({ text, state: 'sent' });
      expect(e.hasOwnChoices(last(e).id)).toBe(false);
    }
    expect(bodies()).toEqual([body(PAGE), body({ helperGates: true }), body({ helperGates: true })]);
  });

  it('New pressed while the start\'s create is on its way waits, and that create keeps its choices through Send again', async () => {
    w = world({ script: answers(2), createRefuse: { status: 400, code: 'bad_request' } } as any);
    const e = await w.dock();
    e.queueStart('from a page', () => undefined, PAGE);
    expect(e.newWaits()).toBe(true);
    e.newConversation();
    expect(last(e)).toMatchObject({ text: 'from a page' });
    await wait();
    expect(last(e)).toMatchObject({ text: 'from a page', state: 'notSent' });
    e.resend(last(e).id);
    await wait();
    expect(last(e)).toMatchObject({ text: 'from a page', state: 'sent' });
    expect(bodies()).toEqual([body(PAGE), body(PAGE)]);
  });
});

describe('a second start is followed by its own create key', () => {
  const AT: StartAt = { computer: { project: slot.project, id: slot.computer, name: slot.name }, realm: REALM };
  const PLAN = { agent: 'chat', claude: { model: '' }, strict: false } as unknown as StartOpts;
  it('two chats from New chat on the Claude plan, one after the other: the page goes to the second one', async () => {
    w = world({ script: answers(2), caps: CAPS } as any);
    const e = await w.dock();
    const deps: StartDeps = { engine: () => e, onEngines: () => () => undefined, onPending: (fn) => w!.j.subscribe(() => fn()) };
    const s = starterOf(ACCOUNT, AT, deps)!;
    const sids: Array<string | null> = [];
    for (const text of ['the first', 'the second']) {
      expect(s.start(text, PLAN)).toBe(true);
      await wait();
      const ph = s.state().phase;
      sids.push(e.session());
      expect(ph, text).toMatchObject({ k: 'opened', ref: { sid: e.session() } });
      expect(s.settle(ph)).toBe(true);
    }
    expect(new Set(sids).size).toBe(2);
    s.release();
  });

  it('before its own create has a key, a first message has none', async () => {
    w = world({ script: answers(2), caps: CAPS } as any);
    const e = await w.dock();
    e.queueStart('the first', () => undefined, CLAUDE);
    await wait();
    expect(e.createKeyOf(last(e).id)).toBe(keys()[0]);
    // The plan is asked first, and that read does not answer yet.
    let answer: () => void = () => undefined;
    const real = w.agent.planAgents.bind(w.agent);
    (w.agent as any).planAgents = (realm: string) => new Promise((ok, no) => { answer = () => { real(realm).then(ok, no); }; });
    e.queueStart('the second', () => undefined, CLAUDE);
    await wait(300);
    expect(last(e)).toMatchObject({ text: 'the second', state: 'sending' });
    expect(e.createKeyOf(last(e).id)).toBeNull();
    answer();
    await wait();
    expect(keys()).toHaveLength(2);
    expect(e.createKeyOf(last(e).id)).toBe(keys()[1]);
  });
});

describe('the one repeat for a plan that is not on', () => {
  it('a chat whose create was repeated once does not use up the next chat\'s repeat', async () => {
    w = world({ script: answers(2), caps: CAPS, createRefuse: { status: 409, code: 'delegated_agent_unavailable' } } as any);
    const e = await w.dock();
    for (const [i, text] of ['the first', 'the second'].entries()) {
      // The agent refuses the first create of each chat.
      (w.agent as any).lost.refuse = false;
      if (i) { e.newConversation(); await wait(300); }
      e.queueStart(text, () => undefined, CLAUDE);
      await wait();
      expect(last(e), text).toMatchObject({ text, state: 'sent' });
      expect(creates(), text).toHaveLength(2 * (i + 1));
    }
  });
});
