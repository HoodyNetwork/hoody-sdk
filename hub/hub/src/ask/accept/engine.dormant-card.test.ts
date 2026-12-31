import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hostEnv } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { readActivity } from '../activity';
import { engineActive, type EngineActive } from '../active';
import type { Beat } from '../fake';
import { REQUIRED_CAPS } from '../logic';
import strings from '../strings.en.json';
import { HANDLE, REALM, never, posts, world, type World } from './env';

const sid = 'sess-1';
const ref = { computer: HANDLE, realm: REALM, sid };
let w: World;
let source: EngineActive;
beforeEach(() => { resetApproversForTests(); });
afterEach(() => {
  source.release();
  w.dispose();
  vi.restoreAllMocks();
  resetApproversForTests();
});

function sleeping(card?: 'waiting' | 'not_decided', capable = true) {
  w = world({
    caps: [...REQUIRED_CAPS, 'approval_policy', ...(capable ? ['chat_card_status'] : [])],
    seed: [{ sid, turns: [{ text: 'Review the notes', script: card === 'waiting'
      ? [{ k: 'confirm', tool: 'edit_file', params: { path: 'notes.md' } }]
      : [{ k: 'text', text: 'Review complete.' }] }] }],
  });
  w.agent.setDormant(sid, true, card);
  return openChat();
}

function openChat() {
  const eng = w.pinned(sid);
  eng.open();
  source = engineActive({ current: () => eng, release: () => eng.end() }, ref, () => ({ computer: 'atlas', realm: 'Personal' }));
  return eng;
}

async function running(script: Beat[]) {
  w = world({
    caps: [...REQUIRED_CAPS, 'approval_policy', 'chat_card_status'],
    seed: [{ sid, turns: [{ text: 'Review the notes', script }] }],
  });
  const eng = openChat();
  source.showChat!();
  await w.flush(500);
  expect(w.agent.openStreams(sid)).toBe(1);
  return eng;
}

const approval: Beat = { k: 'confirm', tool: 'edit_file', params: { path: 'notes.md' } };
const lines = () => source.snapshot().blocks.flatMap(b => b.k === 'line' ? [b.text] : []);

describe('opening a sleeping chat with a saved approval', () => {
  it.each(['before', 'after'])('hides the sleep cancellation and gap with the receipt %s wake', async order => {
    const eng = await running([approval]);
    const old = w.agent.peek(sid).gate!;
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const attach = w.agent.attach.bind(w.agent);
    vi.spyOn(w.agent, 'attach').mockImplementationOnce(async (body, realm) => {
      if (order === 'before') await pending;
      return attach(body, realm);
    });
    vi.spyOn(w.agent, 'receipt').mockImplementation(async (_, turn_id) => {
      if (order === 'after') await pending;
      return { turn_id, state: 'cancelled', effects_may_have_occurred: true };
    });
    w.agent.setDormant(sid, true, 'waiting');
    eng.wake();
    await w.flush(500);
    const terminal = () => eng.getSnapshot().conv.turns.at(-1)?.s.terminal?.state;
    if (order === 'before') expect(terminal()).toBe('cancelled');
    else {
      expect(terminal()).toBeUndefined();
      expect(source.snapshot().gates).toHaveLength(1);
    }
    release();
    await w.flush(500);
    expect(terminal()).toBe('cancelled');
    const gate = w.agent.peek(sid).gate!;
    expect(gate.id).not.toBe(old.id);
    expect(source.snapshot().gates).toMatchObject([{ ref: { id: gate.id, generation: gate.generation } }]);
    expect(lines()).not.toContain(strings['ask.o.cancelled']);
    expect(lines()).not.toContain(strings['ask.gap']);
  });

  it('keeps Stopped when the person stopped the turn before sleep', async () => {
    const eng = await running([{ k: 'hold' }]);
    eng.stop();
    await w.flush(500);
    w.agent.setDormant(sid, true);
    eng.wake();
    await w.flush(500);
    expect(eng.getSnapshot().dormant).toBe(true);
    expect(lines()).toContain(strings['ask.o.cancelled']);
  });

  it.each([false, true])('shows an accepted Stop after wake (continued on the same turn %s)', async continued => {
    const eng = await running([
      { k: 'tool', name: 'edit_file', summary: 'notes.md', fail: true, output: 'A step was left waiting for your approval.' },
      approval, { k: 'text', text: 'Reviewing the notes.' }, { k: 'hold' },
    ]);
    const id = w.agent.peek(sid).running;
    w.agent.setDormant(sid, true, 'waiting');
    eng.wake();
    await w.flush(500);
    expect(eng.getSnapshot().conv.turns.at(-1)?.slept).toBe(true);
    expect(source.snapshot().blocks.some(b => b.k === 'steps' && b.state === 'waits')).toBe(true);
    if (continued) {
      expect(eng.decide('once', undefined, source.snapshot().gates[0]!.ref)).not.toBeNull();
      await w.flush(500);
      expect(w.agent.peek(sid).running).toBe(id);
      expect(eng.getSnapshot().conv.turns.at(-1)?.slept).toBeUndefined();
    }
    eng.stop();
    await w.flush(500);
    expect(source.snapshot().gates).toHaveLength(0);
    expect(lines()).toContain(strings['ask.o.cancelled']);
    const steps = source.snapshot().blocks.flatMap(b => b.k === 'steps' ? b.rows.filter(r => r.kind !== 'note') : []);
    expect(steps.length).toBeGreaterThan(0);
    expect(steps.every(r => r.state === 'notDone')).toBe(true);
  });

  it('shows the new gate and decides only that generation, without sending a message', async () => {
    const eng = sleeping('waiting');
    const old = { ...w.agent.peek(sid).gate! };
    source.showChat!();
    await w.flush(500);
    expect(posts(w.agent, 'cardStatus')).toEqual([['cardStatus', [sid, REALM]]]);
    expect(posts(w.agent, 'attach')).toHaveLength(1);
    expect(w.agent.openStreams(sid)).toBe(1);
    const { id, generation } = w.agent.peek(sid).gate!;
    expect(id).not.toBe(old.id);
    expect(generation).not.toBe(old.generation);
    expect(source.snapshot().gates).toMatchObject([{ ref: { id, generation } }]);
    expect(eng.decide('once', undefined, { id, generation })).not.toBeNull();
    await w.flush(500);
    expect(posts(w.agent, 'confirm')).toMatchObject([['confirm', [sid, { gate_id: id, generation, approved: true }]]]);
    for (const method of ['create', 'turn', 'command']) expect(posts(w.agent, method)).toHaveLength(0);
  });

  it('returning to the same chat after it slept again shows and decides only the newest gate', async () => {
    const eng = sleeping('waiting');
    source.showChat!();
    await w.flush(500);
    const first = w.agent.peek(sid).gate!;
    expect(source.snapshot().gates).toMatchObject([{ ref: { id: first.id, generation: first.generation } }]);
    const visible = vi.spyOn(hostEnv(), 'visible').mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    w.agent.setDormant(sid, true, 'waiting');
    eng.wake();
    await w.flush(500);
    expect(eng.getSnapshot().dormant).toBe(true);
    expect(posts(w.agent, 'cardStatus')).toHaveLength(1);
    expect(posts(w.agent, 'attach')).toHaveLength(1);
    visible.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    await w.flush(500);
    expect(posts(w.agent, 'cardStatus')).toHaveLength(2);
    expect(posts(w.agent, 'attach')).toHaveLength(2);
    const { id, generation } = w.agent.peek(sid).gate!;
    expect(id).not.toBe(first.id);
    expect(generation).not.toBe(first.generation);
    expect(source.snapshot().gates).toMatchObject([{ ref: { id, generation } }]);
    expect(eng.decide('once', undefined, { id, generation })).not.toBeNull();
    await w.flush(500);
    expect(posts(w.agent, 'confirm')).toMatchObject([['confirm', [sid, { gate_id: id, generation, approved: true }]]]);
    for (const method of ['create', 'turn', 'command']) expect(posts(w.agent, method)).toHaveLength(0);
  });

  it('an accepted attach is not repeated while state keeps saying asleep', async () => {
    const eng = sleeping('waiting');
    const attach = w.agent.attach.bind(w.agent);
    vi.spyOn(w.agent, 'attach').mockImplementationOnce(async (body, realm) => {
      const answer = await attach(body, realm);
      w.agent.setDormant(sid, true, 'waiting');
      return answer;
    });
    source.showChat!();
    await w.flush(500);
    const reads = posts(w.agent, 'state').length;
    for (let i = 0; i < 3; i++) {
      w.clock.run(30_000);
      await w.flush(500);
    }
    expect(posts(w.agent, 'state').length).toBeGreaterThanOrEqual(reads + 3);
    expect(eng.getSnapshot().dormant).toBe(true);
    expect(posts(w.agent, 'cardStatus')).toHaveLength(1);
    expect(posts(w.agent, 'attach')).toHaveLength(1);
  });

  it('the approval switch joins the wake and Send cannot get ahead of the card', async () => {
    const eng = sleeping('waiting');
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const attach = w.agent.attach.bind(w.agent);
    const calls = vi.spyOn(w.agent, 'attach').mockImplementationOnce(async (body, realm) => {
      await pending;
      return attach(body, realm);
    });
    source.showChat!();
    await w.flush(500);
    expect(calls).toHaveBeenCalledOnce();
    expect(eng.send('Continue')).toBe(false);
    expect(eng.setAuto(false)).toBe(true);
    expect(posts(w.agent, 'yolo')).toHaveLength(0);
    release();
    await w.flush(500);
    expect(calls).toHaveBeenCalledOnce();
    expect(posts(w.agent, 'yolo')).toHaveLength(1);
    expect(source.snapshot().gates).toHaveLength(1);
    for (const method of ['turn', 'command']) expect(posts(w.agent, method)).toHaveLength(0);
  });

  it('reads the row, clears not decided and asks for a new list each time the open chat sleeps', async () => {
    const eng = sleeping('not_decided');
    const cleared = vi.fn();
    const leave = source.showChat!(cleared);
    await w.flush(500);
    expect(eng.getSnapshot()).toMatchObject({ dormant: false, gate: null });
    expect(cleared).toHaveBeenCalledOnce();
    w.agent.setDormant(sid, true, 'not_decided');
    eng.wake();
    await w.flush(500);
    expect(eng.getSnapshot().dormant).toBe(false);
    expect(posts(w.agent, 'cardStatus')).toHaveLength(2);
    expect(posts(w.agent, 'attach')).toHaveLength(2);
    expect(cleared).toHaveBeenCalledTimes(2);
    leave();
    source.showChat!();
    await w.flush(500);
    expect(posts(w.agent, 'attach')).toHaveLength(2);
  });

  it.each([true, false])('no field or no capability leaves the chat asleep (capable %s)', async capable => {
    const eng = sleeping(capable ? undefined : 'waiting', capable);
    source.showChat!();
    await w.flush(500);
    w.clock.run(30_000);
    await w.flush();
    expect(eng.getSnapshot().dormant).toBe(true);
    expect(posts(w.agent, 'state').length).toBeGreaterThan(1);
    expect(posts(w.agent, 'cardStatus')).toHaveLength(capable ? 1 : 0);
    expect(posts(w.agent, 'attach')).toHaveLength(0);
  });

  it.each([false, true])('waits for a hidden page to be shown (row already requested %s)', async started => {
    sleeping('waiting');
    await w.flush(500);
    const visible = vi.spyOn(hostEnv(), 'visible').mockReturnValue(started);
    source.showChat!();
    visible.mockReturnValue(false);
    await w.flush(500);
    expect(posts(w.agent, 'cardStatus')).toHaveLength(started ? 1 : 0);
    expect(posts(w.agent, 'attach')).toHaveLength(0);
    visible.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    await w.flush(500);
    expect(posts(w.agent, 'cardStatus')).toHaveLength(1);
    expect(posts(w.agent, 'attach')).toHaveLength(1);
  });

  it('an unshown holder and an activity count only read, and leaving discards an outstanding row', async () => {
    const eng = sleeping('not_decided');
    await w.flush(500);
    expect(eng.getSnapshot().dormant).toBe(true);
    await readActivity(w.agent, [eng.record!], [{ realm: REALM, sid, status: 'not_decided' }]);
    expect(posts(w.agent, 'cardStatus')).toHaveLength(0);
    const leave = source.showChat!();
    expect(posts(w.agent, 'cardStatus')).toHaveLength(1);
    leave();
    await w.flush(500);
    expect(posts(w.agent, 'attach')).toHaveLength(0);
  });

  it.each(['waiting', 'empty', 'failed', 'unanswered'])('Send waits for the row (%s) and only a waiting card holds the message back', async outcome => {
    const eng = sleeping(outcome === 'waiting' ? 'waiting' : undefined);
    await w.flush(500);
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const read = w.agent.cardStatus.bind(w.agent);
    const calls = vi.spyOn(w.agent, 'cardStatus').mockImplementationOnce(async (id, realm) => {
      await pending;
      if (outcome === 'failed') throw new Error('Read failed');
      return read(id, realm);
    });
    source.showChat!();
    expect(calls).toHaveBeenCalledOnce();
    expect(eng.send('Continue')).toBe(true);
    await w.flush();
    if (outcome === 'unanswered') {
      w.clock.run(19_999);
      await w.flush();
    }
    for (const method of ['attach', 'turn', 'command']) expect(posts(w.agent, method)).toHaveLength(0);
    if (outcome === 'unanswered') w.clock.run(1);
    else release();
    await w.flush(500);
    expect(calls).toHaveBeenCalledOnce();
    expect(posts(w.agent, 'attach')).toHaveLength(1);
    expect(posts(w.agent, 'command')).toHaveLength(0);
    expect(posts(w.agent, 'turn')).toHaveLength(outcome === 'waiting' ? 0 : 1);
    if (outcome === 'waiting') {
      expect(source.snapshot().gates).toHaveLength(1);
      expect(Object.values(eng.getSnapshot().conv.users)).toContainEqual(expect.objectContaining({
        text: 'Continue', state: 'notSent', reason: 'ask.busyWaits',
      }));
    }
  });

  it('a wake refused for the agent’s sign-in is tried again when the person comes back to the chat', async () => {
    const eng = sleeping('waiting');
    vi.spyOn(w.agent, 'attach').mockRejectedValueOnce({ status: 503, code: 'restriction_unknown', details: { cause: 'login_refused' } });
    const leave = source.showChat!();
    await w.flush(500);
    expect(source.snapshot().gates).toHaveLength(0);
    leave();
    await w.flush(500);
    expect(w.agent.attach).toHaveBeenCalledOnce();
    source.showChat!();
    await w.flush(500);
    expect(w.agent.attach).toHaveBeenCalledTimes(2);
    expect(eng.getSnapshot().dormant).toBe(false);
    expect(source.snapshot().gates).toHaveLength(1);
  });

  it('a message that waits for the row never passes a waiting card, also when the person leaves meanwhile', async () => {
    const eng = sleeping('waiting');
    await w.flush(500);
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const read = w.agent.cardStatus.bind(w.agent);
    vi.spyOn(w.agent, 'cardStatus').mockImplementationOnce(async (id, realm) => { await pending; return read(id, realm); });
    const leave = source.showChat!();
    expect(eng.send('Continue')).toBe(true);
    await w.flush();
    leave();
    release();
    await w.flush(500);
    for (const method of ['turn', 'command']) expect(posts(w.agent, method)).toHaveLength(0);
    expect(Object.values(eng.getSnapshot().conv.users)).toContainEqual(expect.objectContaining({
      text: 'Continue', state: 'notSent', reason: 'ask.busyWaits',
    }));
  });

  it('a card saved after the first look is there when the page is shown again', async () => {
    const eng = sleeping('waiting');
    w.agent.setDormant(sid, true, undefined);
    source.showChat!();
    await w.flush(500);
    expect(eng.getSnapshot().dormant).toBe(true);
    const visible = vi.spyOn(hostEnv(), 'visible').mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    w.agent.setDormant(sid, true, 'waiting');
    visible.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    await w.flush(500);
    expect(posts(w.agent, 'cardStatus')).toHaveLength(2);
    expect(posts(w.agent, 'attach')).toHaveLength(1);
    expect(source.snapshot().gates).toHaveLength(1);
  });

  it('a failed row read waits for the dormant interval before trying again', async () => {
    const eng = sleeping('waiting');
    const read = vi.spyOn(w.agent, 'cardStatus').mockRejectedValueOnce({ status: 503 });
    source.showChat!();
    await w.flush(500);
    eng.wake();
    await w.flush();
    expect(read).toHaveBeenCalledOnce();
    expect(posts(w.agent, 'attach')).toHaveLength(0);
    w.clock.run(30_000);
    await w.flush(500);
    expect(read).toHaveBeenCalledTimes(2);
    expect(posts(w.agent, 'attach')).toHaveLength(1);
  });

  it.each(['refused', 'unanswered'])('a %s wake keeps the notice until Try again', async outcome => {
    sleeping('waiting');
    const attach = vi.spyOn(w.agent, 'attach');
    if (outcome === 'refused') attach.mockRejectedValueOnce({ status: 403 });
    else attach.mockImplementationOnce(() => never());
    source.showChat!();
    await w.flush(500);
    w.clock.run(20_000);
    await w.flush();
    w.clock.run(30_000);
    await w.flush();
    expect(source.snapshot().computer).toEqual({ k: 'unreachable', chat: true });
    expect(attach).toHaveBeenCalledOnce();
    source.reopen!();
    await w.flush(500);
    expect(attach).toHaveBeenCalledTimes(2);
    expect(source.snapshot().gates).toHaveLength(1);
    expect(source.snapshot().computer).toBeUndefined();
  });
});
