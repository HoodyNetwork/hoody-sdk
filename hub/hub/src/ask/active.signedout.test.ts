// A message sent in an open chat while the computer's agent is signed out, through the real engine and the kit's active source.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { createLeaseManager } from '@kit/agent/lease';
import { engineActive, type ActiveDeps } from './active';
import { prepare } from './attach';
import { routeFor } from './conv';
import { scripts } from './fake';
import { REQUIRED_CAPS } from './logic';
import { HANDLE, REALM, settleReal, world, type World } from './accept/env';
import en from './strings.en.json';

let w: World | null = null;
beforeEach(() => { resetApproversForTests(); });
afterEach(() => { w?.dispose(); w = null; resetApproversForTests(); });

const lease = { lease_id: 'L1', expires_at: new Date(Date.now() + 900000).toISOString() };
const deps = (): ActiveDeps => ({
  approvers: { state: () => ({ phase: 'none' }), subscribe: () => () => undefined } as any,
  leases: createLeaseManager({
    api: () => ({ acquire: async () => ({ ok: true, body: lease }), renew: async () => ({ ok: true, body: lease }), release: async () => ({ ok: true, body: { status: 'ok', released: true } }) }) as any,
    store: { read: () => undefined, write: () => undefined }, graceMs: 0,
  }) as any,
  pending: () => [], onPending: () => () => undefined,
  set: (fn, ms) => w!.clock.set(fn, ms), clear: (id) => w!.clock.clear(id as any), decode: () => new Uint8Array(), waitMs: 60000,
});
const calls = () => (w!.agent.log as any[]).map((x) => x[0]).filter((x) => ['create', 'signIn', 'turn', 'command'].includes(x));

/** A chat with one finished turn, open on its own page. `out`: the agent refuses the next message, as one signed out does. */
async function chat() {
  // The first reply ends; one after it goes on until it is stopped.
  // The page's engines share what they hold of a chat (registry.ts), so a chat opened again shows its rows.
  w = world({ script: [scripts.dashboard, [{ k: 'text', text: 'Working.' }, { k: 'hold' }]] as any, shareStore: true });
  const dock = await w.dock();
  dock.send('Build a dashboard');
  await w.flush(8000); await settleReal(5); await w.flush(500);
  const sid = dock.getSnapshot().conv.sid as string;
  const eng = w.pinned(sid);
  eng.open();
  const src = engineActive({ current: () => eng, release: () => undefined }, { computer: HANDLE, realm: REALM, sid }, () => ({ computer: 'atlas', realm: 'Personal' }), deps());
  src.subscribe(() => undefined);
  await w.flush(1500); await settleReal(5);
  (w.agent.log as any[]).length = 0;
  const agent = w.agent as any;
  agent.signIn = () => { agent.log.push(['signIn', []]); return Promise.resolve({ kind: 'signedIn' }); };
  // `cause`: what the refusal names (null: an older agent, which names none).
  const out = (route: 'turn' | 'command', cause: 'login_refused' | 'platform_unavailable' | null = 'login_refused') => {
    const real = agent[route].bind(agent);
    agent[route] = (...a: unknown[]) => { agent[route] = real; agent.log.push([route, a]); return agent.no(503, 'restriction_unknown', cause ? { details: { cause } } : {}); };
  };
  const wait = async (p: Promise<unknown>) => { let o: unknown = 'still waiting'; void p.then((x) => { o = x; }); await w!.flush(3000); await settleReal(5); await w!.flush(3000); return o; };
  return { eng, src, out, wait };
}

describe('a message in an open chat while the agent is signed out', () => {
  const last = (c: Awaited<ReturnType<typeof chat>>) => Object.values(c.eng.getSnapshot().conv.users).at(-1) as any;
  /** What became of each copy of the message that stands in the chat. */
  const rows = (c: Awaited<ReturnType<typeof chat>>) => Object.values(c.eng.getSnapshot().conv.users).filter((u) => u.text === 'And the logs?').map((u) => u.state);

  it('says that the agent is signed out; sending again signs it in first, and each message goes once', async () => {
    const c = await chat();
    c.out('turn');
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'refused', code: 'not_sent', why: en['ask.agentOut'] });
    // The page's box still has the text: the chat shows no second copy that could be sent too.
    expect(rows(c)).toEqual([]);
    expect(calls()).toEqual(['turn']);
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'done' });
    expect(rows(c)).toEqual(['sent']);
    expect(calls()).toEqual(['turn', 'signIn', 'turn']);
  });

  it('an older agent that names no cause: never "signed out" as a fact; sending again still signs it in first', async () => {
    const c = await chat();
    c.out('turn', null);
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'refused', code: 'not_sent', why: en['ask.agentUnsure'] });
    expect(rows(c)).toEqual([]);
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'done' });
    expect(rows(c)).toEqual(['sent']);
    expect(calls()).toEqual(['turn', 'signIn', 'turn']);
  });

  it('Hoody could not be asked: that is said, the text stays, and sending again starts no sign-in', async () => {
    const c = await chat();
    c.out('turn', 'platform_unavailable');
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'refused', code: 'not_sent', why: en['ask.hoodyAway'] });
    expect(rows(c)).toEqual([]);
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'done' });
    expect(rows(c)).toEqual(['sent']);
    expect(calls()).toEqual(['turn', 'turn']);
  });

  it('a file that went with a refused message goes once with the next one', async () => {
    const c = await chat();
    c.out('turn');
    const d = { text: 'And the logs?', files: [{ name: 'shop.log', text: 'line one' }] };
    expect(await c.wait(c.src.send(d))).toMatchObject({ k: 'refused', code: 'not_sent' });
    expect(rows(c)).toEqual([]);
    expect(c.eng.getSnapshot().att.items).toEqual([]);
    expect(await c.wait(c.src.send(d))).toEqual({ k: 'done' });
    expect(last(c).files?.map((f: any) => f.name)).toEqual(['shop.log']);
  });

  it('where the message has left the box (the Ask panel), its row stays and Send again does the same', async () => {
    const c = await chat();
    c.out('turn');
    expect(c.eng.send('And the logs?')).toBe(true);
    await c.wait(Promise.resolve());
    expect(last(c)).toMatchObject({ state: 'notSent', reason: 'ask.agentOut' });
    c.eng.resend(last(c).id);
    await c.wait(Promise.resolve());
    expect(rows(c)).toEqual(['sent']);
    expect(calls()).toEqual(['turn', 'signIn', 'turn']);
  });

  it('a sign-in that is refused sends nothing and says why', async () => {
    const c = await chat();
    c.out('turn');
    await c.wait(c.src.send({ text: 'And the logs?' }));
    (w!.agent as any).signIn = () => Promise.resolve({ kind: 'refused', reason: 'cancelled' });
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'refused', code: 'not_sent', why: en['ask.signCancelled'] });
    expect(calls()).toEqual(['turn']);
    expect(rows(c)).toEqual([]);
    // The person writes on: the longer message signs the agent in and arrives, the shorter one never does.
    (w!.agent as any).signIn = () => Promise.resolve({ kind: 'signedIn' });
    expect(await c.wait(c.src.send({ text: 'And the logs? And the errors?' }))).toEqual({ k: 'done' });
    expect(rows(c)).toEqual([]);
    expect(last(c)).toMatchObject({ text: 'And the logs? And the errors?', state: 'sent' });
  });

  it('a sign-in that waits for the person never reads as a message that may have gone through', async () => {
    const c = await chat();
    c.out('turn');
    await c.wait(c.src.send({ text: 'And the logs?' }));
    let done: (r: unknown) => void = () => undefined;
    (w!.agent as any).signIn = () => new Promise((r) => { done = r; });
    let o: unknown = null;
    void c.src.send({ text: 'And the logs?' }).then((x) => { o = x; });
    await w!.flush(200000);                              // the page waits 60 s for an answer in this stand
    expect(o).toBeNull();
    done({ kind: 'signedIn' });
    await c.wait(Promise.resolve());
    expect(o).toEqual({ k: 'done' });
    expect(calls()).toEqual(['turn', 'turn']);
  });

  it('a message whose answer was lost is never sent again by the sign-in', async () => {
    const c = await chat();
    const agent = w!.agent as any, real = agent.turn.bind(agent);
    agent.turn = (...a: unknown[]) => { agent.turn = real; agent.log.push(['turn', a]); return Promise.reject({ pending: true, kind: 'pending' }); };
    await c.wait(c.src.send({ text: 'And the logs?' }));
    expect(last(c).state).not.toBe('notSent');
    expect(calls()).toEqual(['turn']);
  });

  /** The agent answers the next message with this refusal. */
  const no = (status: number, code: string) => {
    const agent = w!.agent as any, real = agent.turn.bind(agent);
    agent.turn = (...a: unknown[]) => { agent.turn = real; agent.log.push(['turn', a]); return agent.no(status, code); };
  };

  it('refused for another reason, the box still holds it: it stands there alone, with the reason, and goes once from there', async () => {
    const c = await chat();
    no(409, 'turn_in_flight');
    const d = { text: 'And the logs?', files: [{ name: 'shop.log', text: 'line one' }], inBox: () => true };
    expect(await c.wait(c.src.send(d))).toEqual({ k: 'refused', code: 'not_sent', why: en['ask.busy'] });
    expect(rows(c)).toEqual([]);
    expect(c.eng.getSnapshot().att.items).toEqual([]);
    expect(await c.wait(c.src.send(d))).toEqual({ k: 'done' });
    expect(rows(c)).toEqual(['sent']);
    expect(last(c).files?.map((f: any) => f.name)).toEqual(['shop.log']);
    expect(calls()).toEqual(['turn', 'turn']);
  });

  it('a refusal the engine has no words for: the page keeps its own "not sent"', async () => {
    const c = await chat();
    no(503, 'admission_write_failed');
    expect(await c.wait(c.src.send({ text: 'And the logs?', inBox: () => true }))).toEqual({ k: 'refused', code: 'not_sent' });
    expect(rows(c)).toEqual([]);
  });

  it('a code this page does not know proves nothing: never "not sent"', async () => {
    const c = await chat();
    no(422, 'something_new');
    expect(await c.wait(c.src.send({ text: 'And the logs?', inBox: () => true }))).toEqual({ k: 'unknown' });
    expect(rows(c)).toEqual(['unknown']);
  });

  it('files that the agent refuses: said for the box, where they are fixed, not for a row with Edit', async () => {
    const c = await chat();
    no(400, 'bad_request');
    expect(await c.wait(c.src.send({ text: 'And the logs?', files: [{ name: 'shop.log', text: 'line one' }], inBox: () => true }))).toEqual({ k: 'refused', code: 'not_sent', why: en['ask.attRefusedInBox'] });
    expect(rows(c)).toEqual([]);
  });

  it.each([['another reason', () => no(409, 'turn_in_flight')], ['the agent signed out', null]])('%s, the box holds something else by now: the row stays in the chat and Send again sends it once', async (_name, refuse) => {
    const c = await chat();
    if (refuse) refuse(); else c.out('turn');
    expect(await c.wait(c.src.send({ text: 'And the logs?', inBox: () => false }))).toEqual({ k: 'refused', code: 'not_sent', inChat: true });
    expect(rows(c)).toEqual(['notSent']);
    c.eng.resend(last(c).id);
    await c.wait(Promise.resolve());
    expect(rows(c)).toEqual(['sent']);
  });

  it('a lost answer proves nothing: the row stays unproven and the box is never told "not sent"', async () => {
    const c = await chat();
    const agent = w!.agent as any, real = agent.turn.bind(agent);
    agent.turn = (...a: unknown[]) => { agent.turn = real; agent.log.push(['turn', a]); return Promise.reject({ pending: true, kind: 'pending' }); };
    const asked: boolean[] = [];
    const o = await c.wait(c.src.send({ text: 'And the logs?', inBox: () => { asked.push(true); return true; } })) as any;
    expect(o?.k).not.toBe('refused');
    expect(asked).toEqual([]);
    expect(rows(c)).toHaveLength(1);
    expect(rows(c)).not.toContain('notSent');
  });

  /** The agent refused a message as signed out; the next one waits for the sign-in, which `done` ends. */
  const signing = async () => {
    const c = await chat();
    c.out('turn');
    await c.wait(c.src.send({ text: 'And the logs?' }));
    let done: (r: unknown) => void = () => undefined;
    (w!.agent as any).signIn = () => new Promise((r) => { done = r; });
    const got: { o: unknown } = { o: 'still waiting' };
    void c.src.send({ text: 'And the logs?', inBox: () => true }).then((x) => { got.o = x; });
    await w!.flush(500);
    return { c, got, done: (r: unknown) => done(r) };
  };

  /** The same chat opened again on its page, as after another chat or page was shown. */
  const reopened = async (sid: string) => {
    const eng = w!.pinned(sid);
    eng.open();
    const src = engineActive({ current: () => eng, release: () => undefined }, { computer: HANDLE, realm: REALM, sid }, () => ({ computer: 'atlas', realm: 'Personal' }), deps());
    src.subscribe(() => undefined);
    await w!.flush(1500); await settleReal(5);
    return { eng, src };
  };

  it('the chat is left while the sign-in runs: not sent, for certain, and the message stands in the chat with Send again', async () => {
    const { c, got, done } = await signing();
    const sid = c.eng.getSnapshot().conv.sid as string;
    c.eng.end();
    await c.wait(Promise.resolve());
    // The box lets go of it (kit convComposer): it stands in one place.
    expect(got.o).toEqual({ k: 'refused', code: 'not_sent', inChat: true });
    done({ kind: 'signedIn' });
    await c.wait(Promise.resolve());
    expect(calls()).toEqual(['turn']);
    const again = { ...c, ...(await reopened(sid)) };
    expect(rows(again)).toEqual(['notSent']);
    again.eng.resend(last(again).id);
    await c.wait(Promise.resolve());
    expect(rows(again)).toEqual(['sent']);
    expect(calls().filter((x) => x === 'turn')).toHaveLength(2);
  });

  it('left while the sign-in runs, opened again: the chat takes another message', async () => {
    const { c } = await signing();
    const sid = c.eng.getSnapshot().conv.sid as string;
    c.eng.end();
    await c.wait(Promise.resolve());
    const again = await reopened(sid);
    (w!.agent as any).signIn = () => Promise.resolve({ kind: 'signedIn' });
    expect(await c.wait(again.src.send({ text: 'Something else', inBox: () => true }))).toEqual({ k: 'done' });
    expect(rows({ ...c, ...again })).toEqual(['notSent']);
  });

  it('left while the sign-in runs for a Send again: the row in the chat stays not sent', async () => {
    const c = await chat();
    c.out('turn');
    c.eng.send('And the logs?');
    await c.wait(Promise.resolve());
    expect(rows(c)).toEqual(['notSent']);
    (w!.agent as any).signIn = () => new Promise(() => undefined);
    const sid = c.eng.getSnapshot().conv.sid as string;
    c.eng.resend(last(c).id);
    await c.wait(Promise.resolve());
    expect(rows(c)).toEqual(['sending']);
    c.eng.end();
    await c.wait(Promise.resolve());
    expect(rows({ ...c, ...(await reopened(sid)) })).toEqual(['notSent']);
  });

  it('files that Edit brought back into the box stay there when the message is refused again', async () => {
    const c = await chat();
    no(409, 'turn_in_flight');
    c.eng.attach([prepare('p1', 'shop.log', new TextEncoder().encode('line one'), () => '')], 'And the logs?');
    c.eng.send('And the logs?');
    await c.wait(Promise.resolve());
    expect(rows(c)).toEqual(['notSent']);
    expect(c.eng.takeBack(last(c).id)).toBe('And the logs?');
    const names = () => c.eng.getSnapshot().att.items.map((x) => x.name);
    expect(names()).toEqual(['shop.log']);
    no(409, 'turn_in_flight');
    // One more file from the page itself: the page keeps that one, so only it goes.
    const d = { text: 'And the logs?', files: [{ name: 'page.log', text: 'line two' }], inBox: () => true };
    expect(await c.wait(c.src.send(d))).toEqual({ k: 'refused', code: 'not_sent', why: en['ask.busy'] });
    expect(names()).toEqual(['shop.log']);
    expect(await c.wait(c.src.send(d))).toEqual({ k: 'done' });
    expect(last(c).files?.map((f: any) => f.name)).toEqual(['shop.log', 'page.log']);
  });

  it('left once the message is on its way: nobody knows, as ever', async () => {
    const { c, got, done } = await signing();
    (w!.agent as any).turn = (...a: unknown[]) => { (w!.agent as any).log.push(['turn', a]); return new Promise(() => undefined); };
    done({ kind: 'signedIn' });
    await c.wait(Promise.resolve());
    expect(calls()).toEqual(['turn', 'turn']);
    c.eng.end();
    await c.wait(Promise.resolve());
    expect(got.o).toEqual({ k: 'unknown' });
  });

  it('New conversation waits while a message waits for the sign-in', async () => {
    const { c, done } = await signing();
    expect(c.eng.newWaits()).toBe(true);
    done({ kind: 'signedIn' });
    await c.wait(Promise.resolve());
    expect(c.eng.newWaits()).toBe(false);
    expect(rows(c)).toEqual(['sent']);
  });

  it('the wait for an answer begins when the message leaves, not when the sign-in began', async () => {
    const { c, got, done } = await signing();
    await w!.flush(58000);                               // the page waits 60 s for an answer in this stand
    const agent = w!.agent as any, real = agent.turn.bind(agent);
    agent.turn = (...a: unknown[]) => { agent.turn = real; return new Promise((r) => { w!.clock.set(() => r(real(...a)), 10000); }); };
    done({ kind: 'signedIn' });
    await w!.flush(5000); await settleReal(5);
    expect(got.o).toBe('still waiting');
    await w!.flush(10000); await settleReal(5);
    await c.wait(Promise.resolve());
    expect(got.o).toEqual({ k: 'done' });
  });

  it('a chat on a computer that the top bar does not show: says where to pick it, and signs in once it is', async () => {
    const { c, got, done } = await signing();
    done({ kind: 'stale' });
    await c.wait(Promise.resolve());
    // `pick`: the page offers to pick that computer, beside the sentence.
    expect(got.o).toEqual({ k: 'refused', code: 'not_sent', why: en['ask.signMoved'], pick: true });
    expect(rows(c)).toEqual([]);
    let n = 0;
    (w!.agent as any).signIn = () => { n++; return Promise.resolve({ kind: 'signedIn' }); };
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'done' });
    expect(n).toBe(1);
  });

  it('dropped after the sign-in may have reached the agent: only its status is read again, never a second sign-in', async () => {
    const { c, got, done } = await signing();
    (w!.agent as any).o.signUnsure = true;
    done({ kind: 'stale' });
    await c.wait(Promise.resolve());
    expect(got.o).toEqual({ k: 'refused', code: 'not_sent', why: en['ask.signUnknown'] });
    let n = 0;
    (w!.agent as any).signIn = () => { n++; return Promise.resolve({ kind: 'signedIn' }); };
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'done' });
    expect(n).toBe(0);
  });

  it('a sign-in that is made on the computer itself: said once, then the next message goes', async () => {
    const { c, got, done } = await signing();
    done({ kind: 'refused', reason: 'computerLogin' });
    await c.wait(Promise.resolve());
    expect(got.o).toEqual({ k: 'refused', code: 'not_sent', why: en['ask.signNotOffered'] });
    let n = 0;
    (w!.agent as any).signIn = () => { n++; return Promise.resolve({ kind: 'refused', reason: 'computerLogin' }); };
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'done' });
    expect(n).toBe(0);
    expect(rows(c)).toEqual(['sent']);
  });

  it('a sleeping chat whose wake-up is refused says that the agent is signed out; the next message signs it in, wakes the chat and goes once', async () => {
    const c = await chat();
    const agent = w!.agent as any, sid = c.eng.session() as string;
    agent.setDormant(sid, true);
    c.eng.wake();
    await w!.flush(100);
    expect(c.eng.getSnapshot().dormant).toBe(true);
    const real = agent.attach.bind(agent);
    agent.attach = () => { agent.attach = real; return agent.no(503, 'restriction_unknown', { details: { cause: 'login_refused' } }); };
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'refused', code: 'not_sent', why: en['ask.agentOut'] });
    expect(calls()).toEqual([]);
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'done' });
    expect(calls()).toEqual(['signIn', 'turn']);
    expect(rows(c)).toEqual(['sent']);
  });

  it.each(['waiting', 'not_decided', undefined] as const)('a refused wake leaves Send available to sign in, sending only if no approval waits (card status %s)', async card => {
    const sid = 'sess-1';
    w = world({
      caps: [...REQUIRED_CAPS, 'approval_policy', 'chat_card_status'],
      signs: [{ kind: 'signedIn' }],
      seed: [{ sid, turns: [{ text: 'Review the notes', script: card === 'waiting'
        ? [{ k: 'confirm', tool: 'edit_file', params: { path: 'notes.md' } }]
        : [{ k: 'text', text: 'Review complete.' }] }] }],
    });
    w.agent.setDormant(sid, true, card);
    const { eng, src } = await reopened(sid);
    const agent = w.agent, real = agent.attach.bind(agent);
    agent.attach = (...args) => {
      agent.attach = real;
      agent.log.push(['attach', args]);
      return Promise.reject({ status: 503, code: 'restriction_unknown', details: { cause: 'login_refused' } });
    };
    const requests = () => agent.log.map(([name]) => name).filter(name => ['cardStatus', 'attach', 'signIn', 'create', 'turn', 'command'].includes(name));
    const send = async () => {
      const sent = src.send({ text: 'And the logs?', inBox: () => true });
      await w!.flush(3000); await settleReal(5); await w!.flush(3000);
      return sent;
    };
    src.showChat!();
    await w.flush(500);
    if (!card) {
      expect(requests()).toEqual(['cardStatus']);
      expect(await send()).toEqual({ k: 'refused', code: 'not_sent', why: en['ask.agentOut'] });
    }
    expect(requests()).toEqual(['cardStatus', 'attach']);
    expect(src.snapshot().computer).toBeUndefined();
    expect(eng.canSend()).toBe(true);
    expect(eng.getSnapshot().needLogin).toBe(true);
    const sent = await send();
    if (card === 'waiting') {
      expect(sent).toEqual({ k: 'refused', code: 'not_sent', why: en['ask.busyWaits'] });
      expect(requests()).toEqual(['cardStatus', 'attach', 'signIn', 'attach']);
      const { id, generation } = w.agent.peek(sid).gate!;
      expect(src.snapshot().gates).toMatchObject([{ ref: { id, generation } }]);
    } else {
      expect(sent).toEqual({ k: 'done' });
      expect(requests()).toEqual(['cardStatus', 'attach', 'signIn', 'attach', 'turn']);
    }
    src.release();
  });

  it('Allow everything can’t be turned off before a message because the agent is signed out: said as that; the next message signs it in and goes', async () => {
    const c = await chat();
    const agent = w!.agent as any, approval = agent.approval, yolo = agent.yolo;
    const out = () => agent.no(503, 'restriction_unknown', { details: { cause: 'login_refused' } });
    agent.approval = out; agent.yolo = out;
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'refused', code: 'not_sent', why: en['ask.agentOut'] });
    expect(calls()).toEqual([]);
    agent.approval = approval; agent.yolo = yolo;
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'done' });
    expect(calls()).toEqual(['signIn', 'turn']);
  });

  it('a message for the reply that runs is refused for the agent’s login: said as that, and the next one signs it in first', async () => {
    const c = await chat();
    void c.src.send({ text: 'Build a dashboard' });
    await w!.flush(300);
    expect(routeFor(c.eng.getSnapshot().conv)).toBe('command');
    c.out('command');
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'refused', code: 'not_sent', why: en['ask.agentOut'] });
    expect(rows(c)).toEqual([]);
    expect(calls().filter((x) => x === 'command')).toHaveLength(1);
    await c.wait(c.src.send({ text: 'And the logs?' }));
    expect(calls()).toContain('signIn');
    expect(rows(c)).toHaveLength(1);
  });

  it('409 hoody_auth_expired on a message: the agent names it for no message, so it proves nothing and nothing sends the text again', async () => {
    const c = await chat();
    const agent = w!.agent as any, real = agent.turn.bind(agent);
    agent.turn = (...a: unknown[]) => { agent.turn = real; agent.log.push(['turn', a]); return agent.no(409, 'hoody_auth_expired'); };
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'unknown' });
    expect(rows(c)).toEqual(['unknown']);
    expect(calls()).toEqual(['turn']);
  });

  it('another refusal, sent from a place without a box, never says that it may have gone through, and its row stays', async () => {
    const c = await chat();
    const agent = w!.agent as any, real = agent.turn.bind(agent);
    agent.turn = (...a: unknown[]) => { agent.turn = real; agent.log.push(['turn', a]); return agent.no(503, 'admission_write_failed'); };
    expect(await c.wait(c.src.send({ text: 'And the logs?' }))).toEqual({ k: 'refused', code: 'not_sent' });
    expect(rows(c)).toEqual(['notSent']);
    expect(last(c)).toMatchObject({ state: 'notSent', reason: 'ask.failed' });
  });
});
