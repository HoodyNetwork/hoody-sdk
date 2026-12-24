// Every approval and question that waits for a person can be answered here: a helper's as the main agent's, each click reaching the
// very card it was made on, and a Strict chat's while this page holds the chat's approvals. Real engine, real journal, FakeAgent.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApproverState } from '@kit/agent/approver';

// The page's lease manager: `lease.state` is what it says, and only a held lease gives a decision its generation (as the real one).
const lease = vi.hoisted(() => ({ state: { phase: 'none' } as { phase: string; generation?: number }, strict: false, takes: 0, subs: new Set<() => void>() }));
vi.mock('@kit/agent/approver-live', () => {
  const m = {
    open: () => ({
      sid: null, mintTicket: () => null, close: () => undefined,
      setStrict: (on: boolean) => { lease.strict = on; },
      decide: () => (lease.state.phase === 'held' ? { ticket: {}, lease_generation: lease.state.generation ?? 1 } : null),
    }),
    state: () => lease.state,
    subscribe: (fn: () => void) => { lease.subs.add(fn); return () => { lease.subs.delete(fn); }; },
    takeOver: () => { lease.takes += 1; return Promise.resolve(lease.state); },
    stamp: () => 0, noteEpoch: () => undefined,
  };
  return { approvers: () => m, resetApproversForTests: () => undefined };
});
import { engineActive, liveDeps, WAIT_MS, type ActiveDeps } from './active';
import type { AskEngine } from './engine';
import type { Beat } from './fake';
import { HANDLE, REALM, posts, world, type World, type WorldOptions } from './accept/env';

let w: World | null = null;
afterEach(() => { w?.dispose(); w = null; lease.state = { phase: 'none' }; lease.strict = false; lease.takes = 0; lease.subs.clear(); vi.restoreAllMocks(); });

const setLease = (s: ApproverState) => { lease.state = s as any; lease.subs.forEach((f) => f()); };
const helper = (command: string, more: object = {}): Beat => ({ k: 'helper', tool: 'bash', params: { command }, lifeMs: 600_000, ...more });
const ask = (question: string, options: string[]): Beat => ({ k: 'helper', tool: '', params: {}, lifeMs: 600_000, question, options });

function sourceOf(x: World, eng: AskEngine, sid: string, waitMs = WAIT_MS) {
  const live = liveDeps();
  const d: ActiveDeps = {
    approvers: live.approvers,
    leases: { track: () => ({ set: () => undefined, close: () => undefined }), state: () => ({ phase: 'held' }), subscribe: () => () => undefined } as any,
    pending: (h) => x.j.pending(h), onPending: (fn) => x.j.subscribe(fn), set: (fn, ms) => x.clock.set(fn, ms), clear: (id) => x.clock.clear(id),
    decode: live.decode, waitMs,
  };
  return engineActive({ current: () => eng, release: () => undefined }, { computer: HANDLE, realm: REALM, sid }, () => ({ computer: 'atlas', realm: 'Personal' }), d);
}
/** A chat whose turn parked the cards of `script`, opened on the AI page. */
async function parked(script: Beat[], o: WorldOptions = {}) {
  w = world({ script: [script], ...o });
  const first = await w.dock();
  first.setAuto(false);
  first.send('Go');
  await w.flush(500);
  const sid = first.record!.s!;
  const eng = w.pinned(sid);
  eng.open();
  await w.flush(500);
  return { eng, sid, src: sourceOf(w, eng, sid) };
}
const card = (src: ReturnType<typeof sourceOf>, what: string) => src.snapshot().gates.find((g) => (g.gate.params?.command ?? g.gate.question) === what)!;
const sent = (m: 'confirm' | 'answer') => posts(w!.agent, m).map((x) => (x[1] as any)[1]);

describe('a helper that asks', () => {
  it('its approval is allowed here, once, naming its own card', async () => {
    const { src } = await parked([helper('du -sh /home'), { k: 'text', text: 'Checking.' }]);
    const g = card(src, 'du -sh /home');
    expect(g.helper).toBe(true);
    const p = src.decide(g.ref, { choice: 'once' });
    await w!.flush(1000);
    expect(await p).toEqual({ k: 'done' });
    expect(sent('confirm')).toEqual([expect.objectContaining({ gate_id: g.ref.id, generation: g.ref.generation, approved: true })]);
    expect(src.snapshot().gates).toEqual([]);
  });
  it('its approval is denied here', async () => {
    const { src } = await parked([helper('rm -rf /srv/old'), { k: 'text', text: 'Checking.' }]);
    const g = card(src, 'rm -rf /srv/old');
    const p = src.decide(g.ref, { choice: 'deny' });
    await w!.flush(1000);
    expect(await p).toEqual({ k: 'done' });
    expect(sent('confirm')).toEqual([expect.objectContaining({ gate_id: g.ref.id, approved: false })]);
    expect(src.snapshot().gates).toEqual([]);
  });
  it('its question is answered here', async () => {
    const { src } = await parked([ask('Which branch?', ['main', 'dev']), { k: 'text', text: 'Checking.' }]);
    const g = card(src, 'Which branch?');
    expect(g).toMatchObject({ helper: true, gate: { kind: 'question' } });
    const p = src.answer(g.ref, 'dev');
    await w!.flush(1000);
    expect(await p).toEqual({ k: 'done' });
    expect(sent('answer')).toEqual([expect.objectContaining({ gate_id: g.ref.id, generation: g.ref.generation, answer: 'dev' })]);
    expect(src.snapshot().gates).toEqual([]);
  });
  it('the card names the step that started the helper', async () => {
    const step: Beat = { k: 'tool', name: 'spawn_agent', summary: 'reviewer: read the diff', input: { agent_type: 'reviewer', prompt: 'read the diff' } };
    // Its turn is over: the step is read from the history.
    const { src } = await parked([step, helper('git diff')]);
    expect(src.snapshot().facts.turn).toBe(false);
    expect(card(src, 'git diff')).toMatchObject({ helper: true, helperName: 'reviewer: read the diff' });
    w!.dispose();
    // Its turn still runs: the step is the stream's.
    const live = await parked([step, helper('git diff'), { k: 'hold' }]);
    expect(live.src.snapshot().facts.turn).toBe(true);
    expect(card(live.src, 'git diff')).toMatchObject({ helper: true, helperName: 'reviewer: read the diff' });
  });
  it('two helpers and the main agent ask at once: each answer reaches the card it was made on', async () => {
    const { src } = await parked([helper('one'), helper('two', { offerSession: true }), { k: 'confirm', tool: 'bash', params: { command: 'main' } }, { k: 'text', text: 'Done.' }]);
    expect(src.snapshot().gates).toHaveLength(3);
    const [one, two, main] = ['one', 'two', 'main'].map((c) => card(src, c)) as [ReturnType<typeof card>, ReturnType<typeof card>, ReturnType<typeof card>];
    expect([one.helper, two.helper, main.helper]).toEqual([true, true, false]);
    for (const [g, choice, left] of [[two, 'session', ['one', 'main']], [main, 'once', ['one']], [one, 'deny', []]] as const) {
      const p = src.decide(g.ref, { choice });
      await w!.flush(1000);
      expect(await p).toEqual({ k: 'done' });
      expect(src.snapshot().gates.map((x) => x.gate.params?.command).sort()).toEqual([...left].sort());
    }
    expect(sent('confirm')).toEqual([
      expect.objectContaining({ gate_id: two.ref.id, approved: true, session_scope: true }),
      expect.objectContaining({ gate_id: main.ref.id, approved: true }),
      expect.objectContaining({ gate_id: one.ref.id, approved: false }),
    ]);
  });
  it('an approval that ended before the click is not sent, and no other card is answered for it', async () => {
    const { src } = await parked([{ ...helper('short'), lifeMs: 2000 } as Beat, helper('long')]);
    const gone = card(src, 'short');
    await w!.flush(3000);
    expect(src.snapshot().gates.map((x) => x.gate.params?.command)).toEqual(['long']);
    expect(await src.decide(gone.ref, { choice: 'once' })).toMatchObject({ k: 'refused' });
    await w!.flush(1000);
    expect(sent('confirm')).toEqual([]);
    expect(src.snapshot().gates).toHaveLength(1);
  });
  it('a message typed while only a helper waits goes to the main agent and leaves the helper’s card', async () => {
    const { src } = await parked([], { script: [[ask('Which branch?', ['main', 'dev']), { k: 'text', text: 'Done.' }], [{ k: 'text', text: 'Tests too.' }]] });
    await w!.flush(3000);
    expect(src.snapshot().facts).toMatchObject({ gate: 'question', helperOnly: true, turn: false });
    const p = src.send({ text: 'Also check the tests' });
    await w!.flush(1000);
    expect(await p).toEqual({ k: 'done' });
    expect(sent('answer')).toEqual([]);
    expect(src.snapshot().gates.map((x) => x.gate.question)).toEqual(['Which branch?']);
  });
  it('an answer whose record could not be stored is not sent, and is said only while its own card waits', async () => {
    const { src, sid } = await parked([helper('du -sh /home'), helper('rm -rf /srv/old'), { k: 'text', text: 'Checking.' }]);
    const said = () => src.snapshot().blocks.some((b) => b.k === 'line' && b.key === 'notKept');
    const g = card(src, 'du -sh /home');
    const real = w!.fs.setItem.bind(w!.fs);
    const full = vi.spyOn(w!.fs, 'setItem').mockImplementation((k: string, v: string) => { if (k === 'hub_ai_req_v1') throw new Error('full'); real(k, v); });
    const p = src.decide(g.ref, { choice: 'once' });
    await w!.flush(1000);
    expect(await p).toMatchObject({ k: 'refused' });
    expect(sent('confirm')).toEqual([]);
    expect(said()).toBe(true);
    full.mockRestore();
    // Another tab answers that card; the one still waiting was never pressed.
    const eng = w!.pinned(sid, 'B');
    eng.open();
    await w!.flush(500);
    const other = sourceOf(w!, eng, sid);
    const q = w!.asB(() => other.decide(g.ref, { choice: 'deny' }));
    await w!.flush(10_000);
    await q;
    expect(src.snapshot().gates.map((x) => x.gate.params?.command)).toEqual(['rm -rf /srv/old']);
    expect(said()).toBe(false);
  });
  it('the same card in two tabs: one decision goes out', async () => {
    const { src, sid } = await parked([helper('du -sh /home'), { k: 'text', text: 'Checking.' }]);
    const eng = w!.pinned(sid, 'B');
    eng.open();
    await w!.flush(500);
    const other = sourceOf(w!, eng, sid);
    const g = card(src, 'du -sh /home');
    expect(card(other, 'du -sh /home').ref).toEqual(g.ref);
    const a = src.decide(g.ref, { choice: 'once' });
    const b = w!.asB(() => other.decide(g.ref, { choice: 'deny' }));
    await w!.flush(3000);
    await Promise.all([a, b]);
    expect(sent('confirm')).toHaveLength(1);
    expect(src.snapshot().gates).toEqual([]);
    expect(other.snapshot().gates).toEqual([]);
  });
});

describe('a chat that asks every time (Strict)', () => {
  it.each(['elsewhere', 'expired', 'acquiring', 'none', 'failing'] as const)('with the approvals %s and a card waiting, no message leaves either, and none is offered in its place', async (phase) => {
    const { src } = await parked([{ k: 'confirm', tool: 'bash', params: { command: 'make' } }, { k: 'text', text: 'Done.' }], { approvalMode: 'always', leaseRequired: true });
    setLease({ phase } as ApproverState);
    const why = phase === 'elsewhere' ? 'approver_elsewhere' : 'prerequisites';
    for (const a of ['send', 'followUp', 'interruptSend'] as const) expect(src.can(a), a).toMatchObject({ ok: false, reason: why });
    const writes = () => w!.agent.log.filter(([m]) => /^(turn|command|interrupt|cancel|create|attach|confirm|answer)$/.test(m)).length;
    const n = writes();
    expect(await src.send({ text: 'Also run the tests' })).toEqual({ k: 'refused', code: why });
    await w!.flush(1000);
    expect(writes()).toBe(n);
    expect(card(src, 'make').decision).toBeNull();
  });
  it('a message goes while nothing waits; once a card comes between typing and sending it does not, until this page holds the approvals', async () => {
    const step = (summary: string): Beat => ({ k: 'tool', name: 'read_file', summary });
    const { src } = await parked([], {
      approvalMode: 'always', leaseRequired: true, pace: 100,
      script: [[{ k: 'text', text: 'Done.' }], [step('a.txt'), step('b.txt'), step('c.txt'), step('d.txt'), { k: 'confirm', tool: 'bash', params: { command: 'make' } }, { k: 'text', text: 'Done.' }]],
    });
    await w!.flush(2000);
    const messages = () => posts(w!.agent, 'command').length + posts(w!.agent, 'turn').length;
    // The first reply is over, nothing waits, and another window has the approvals: the next message goes, once.
    setLease({ phase: 'elsewhere' });
    expect(src.snapshot().gates).toEqual([]);
    expect(src.can('send')).toEqual({ ok: true });
    const m = messages();
    const first = src.send({ text: 'Build it' });
    await w!.flush(100);
    expect(messages()).toBe(m + 1);
    // Its reply runs, still without a card: a message typed now may go.
    expect(src.snapshot().gates).toEqual([]);
    expect(src.can('followUp')).toEqual({ ok: true });
    for (let i = 0; i < 60 && src.snapshot().gates.length === 0; i++) await w!.flush(100);
    expect(await first).toEqual({ k: 'done' });
    expect(card(src, 'make')).toBeTruthy();
    const n = messages();
    expect(await src.send({ text: 'Typed before the card came' })).toEqual({ k: 'refused', code: 'approver_elsewhere' });
    await w!.flush(1000);
    expect(messages()).toBe(n);
    setLease({ phase: 'held', generation: 2 });
    const p = src.send({ text: 'Typed before the card came' });
    await w!.flush(5000);
    expect(await p).toEqual({ k: 'done' });
    expect(messages()).toBe(n + 1);
    expect(sent('confirm')).toEqual([]);
  });
  it('a helper’s approval needs the chat’s approvals as the main agent’s does, and the decision names its card alone', async () => {
    const { src } = await parked([helper('make', { offerSession: false }), helper('rm -r build', { offerSession: false }), { k: 'text', text: 'Done.' }], { approvalMode: 'always', leaseRequired: true });
    const g = card(src, 'rm -r build');
    for (const phase of ['none', 'elsewhere', 'expired'] as const) {
      setLease({ phase } as ApproverState);
      expect(src.can('decide', g.ref).ok, phase).toBe(false);
      expect((await src.decide(g.ref, { choice: 'once' })).k, phase).toBe('refused');
    }
    await w!.flush(500);
    expect(sent('confirm')).toEqual([]);
    setLease({ phase: 'held', generation: 6 });
    const p = src.decide(g.ref, { choice: 'once' });
    await w!.flush(1000);
    expect(await p).toEqual({ k: 'done' });
    expect(sent('confirm')).toEqual([expect.objectContaining({ gate_id: g.ref.id, lease_generation: 6 })]);
    expect(card(src, 'make'), 'the other helper’s card still waits').toBeTruthy();
  });
  it.each(['elsewhere', 'expired', 'acquiring', 'none', 'failing'] as const)('with the approvals %s nothing is sent, and the card can be decided once this page holds them', async (phase) => {
    const { src } = await parked([{ k: 'confirm', tool: 'bash', params: { command: 'make' } }, { k: 'text', text: 'Done.' }], { approvalMode: 'always', leaseRequired: true });
    setLease({ phase } as ApproverState);
    const g = card(src, 'make');
    expect(src.approvals!.phase()).toBe(phase);
    expect(src.can('decide', g.ref)).toMatchObject({ ok: false, reason: phase === 'elsewhere' ? 'approver_elsewhere' : 'prerequisites' });
    expect((await src.decide(g.ref, { choice: 'once' })).k).toBe('refused');
    await w!.flush(500);
    expect(sent('confirm')).toEqual([]);
    expect(await src.approvals!.take(), 'still held by another window').toBe(false);
    expect(lease.takes).toBe(1);
    setLease({ phase: 'held', generation: 4 });
    expect(await src.approvals!.take()).toBe(true);
    const p = src.decide(g.ref, { choice: 'once' });
    await w!.flush(1000);
    expect(await p).toEqual({ k: 'done' });
    expect(sent('confirm')).toEqual([expect.objectContaining({ gate_id: g.ref.id, lease_generation: 4 })]);
  });
  it('its approval is allowed here while this page holds the chat’s approvals', async () => {
    const { src } = await parked([{ k: 'confirm', tool: 'bash', params: { command: 'make' } }, { k: 'text', text: 'Done.' }], { approvalMode: 'always', leaseRequired: true });
    expect(lease.strict).toBe(true);
    setLease({ phase: 'held', generation: 3 });
    const g = card(src, 'make');
    expect(src.can('decide')).toEqual({ ok: true });
    const p = src.decide(g.ref, { choice: 'once' });
    await w!.flush(1000);
    expect(await p).toEqual({ k: 'done' });
    expect(sent('confirm')).toEqual([expect.objectContaining({ gate_id: g.ref.id, lease_generation: 3, approved: true })]);
  });
  it('an answer that got lost is never sent again, the approvals lost meanwhile or not: it stays not known until the agent’s state says', async () => {
    const { src } = await parked([{ k: 'confirm', tool: 'bash', params: { command: 'make' } }, { k: 'text', text: 'Done.' }], { approvalMode: 'always', leaseRequired: true, decisionLost: true, decisionLag: 60_000 });
    setLease({ phase: 'held', generation: 3 });
    const g = card(src, 'make');
    // Lost between the press and the request: the agent refuses an answer without the approvals. Nothing was decided, the card says
    // so by staying as it was, and it can be answered once they are back.
    const early = src.decide(g.ref, { choice: 'once' });
    setLease({ phase: 'elsewhere' });
    await w!.flush(1000);
    expect(await early).toMatchObject({ k: 'refused' });
    for (const b of sent('confirm')) expect(b.lease_generation).toBeUndefined();
    expect(card(src, 'make').decision).toBeNull();
    const n = sent('confirm').length;
    setLease({ phase: 'held', generation: 3 });
    // Lost once it is on its way: not known, and never a second one.
    const p = src.decide(g.ref, { choice: 'once' });
    await w!.flush(200);
    expect(sent('confirm')).toHaveLength(n + 1);
    setLease({ phase: 'elsewhere' });
    await w!.flush(WAIT_MS + 1000);
    expect(await p).toEqual({ k: 'unknown' });
    expect(card(src, 'make').decision).toBe('unknown');
    for (const phase of ['elsewhere', 'held'] as const) {
      setLease({ phase, generation: 4 });
      expect((await src.decide(g.ref, { choice: 'once' })).k, phase).toBe('refused');
      expect((await src.decide(g.ref, { choice: 'deny' })).k, phase).toBe('refused');
    }
    // Check again only reads, and needs no approvals.
    setLease({ phase: 'elsewhere' });
    expect(src.can('check')).toEqual({ ok: true });
    const reads = w!.agent.log.filter(([m]) => m === 'state').length;
    void src.check({ key: g.key, kind: 'decision' });
    await w!.flush(500);
    expect(w!.agent.log.filter(([m]) => m === 'state').length).toBeGreaterThan(reads);
    expect(sent('confirm')).toHaveLength(n + 1);
    // The agent applies it: the card goes, still answered once.
    await w!.flush(60_000);
    expect(src.snapshot().gates).toEqual([]);
    expect(sent('confirm')).toHaveLength(n + 1);
  });
  it('a card that comes between typing and sending: the message follows the rule for a waiting card and never answers it', async () => {
    const { src } = await parked([{ k: 'tool', name: 'read_file', summary: 'a.txt' }, { k: 'confirm', tool: 'bash', params: { command: 'make' } }, { k: 'text', text: 'Done.' }], { approvalMode: 'always', leaseRequired: true });
    expect(card(src, 'make')).toBeTruthy();
    // Typed while nothing waited, sent now: without the approvals nothing leaves.
    setLease({ phase: 'elsewhere' });
    expect(await src.send({ text: 'Also run the tests' })).toEqual({ k: 'refused', code: 'approver_elsewhere' });
    expect(posts(w!.agent, 'command')).toHaveLength(0);
    // With them it waits behind the card, as any follow-up does.
    setLease({ phase: 'held', generation: 3 });
    const p = src.send({ text: 'Also run the tests' });
    await w!.flush(1000);
    expect(await p).toEqual({ k: 'done' });
    expect(sent('confirm')).toEqual([]);
    expect(sent('answer')).toEqual([]);
    expect(card(src, 'make').decision).toBeNull();
  });
  it('takes the next message once nothing waits: the page gives the approvals back with the last card', async () => {
    const { src } = await parked([{ k: 'text', text: 'Done.' }], { approvalMode: 'always', leaseRequired: true });
    await w!.flush(3000);
    expect(src.snapshot().gates).toEqual([]);
    expect(lease.strict).toBe(false);
    expect(src.can('send')).toEqual({ ok: true });
    // Automatic approval stays refused: that rule is the chat's own, not the lease's.
    for (const phase of ['none', 'elsewhere', 'held'] as const) {
      setLease({ phase, generation: 5 } as ApproverState);
      expect(src.can('autoApproveTurn'), phase).toEqual({ ok: false, reason: 'strict_refuses_automatic' });
      expect(src.can('setYolo'), phase).toEqual({ ok: false, reason: 'strict_refuses_automatic' });
      expect(src.can('setRules'), phase).toEqual({ ok: false, reason: 'strict_refuses_rules' });
    }
    const n = posts(w!.agent, 'turn').length;
    expect(await src.send({ text: 'Go on' }, { autoApproveTurn: true })).toEqual({ k: 'refused', code: 'strict_refuses_automatic' });
    expect(posts(w!.agent, 'turn')).toHaveLength(n);
    const p = src.send({ text: 'Go on' });
    await w!.flush(1000);
    expect(await p).toEqual({ k: 'done' });
    expect(posts(w!.agent, 'turn')).toHaveLength(n + 1);
  });
});
