// A message on a journaled engine that waits until it is known whether the open thing it names was taken back: its entry stands in the
// request store meanwhile. It leaves once when a tab shows the thing again; taken back, or in a chat that is left, it is not sent and no
// entry stays, so nothing reads later as "may have gone through". Real journal over the fake storage.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { agentStartText } from '@kit/ask';
import { aboutContext } from '@kit/askAbout.pure';
import { ABOUT_WAIT_MS, aboutAway, aboutBack } from '@kit/askAboutEnded';
import { world, type World } from './accept/env';
import type * as C from './conv';
import { scripts } from './fake';
import { REQ_KEY } from './journal/storage';

let w: World | null = null;
let n = 0;
beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });
afterEach(() => { vi.useRealTimers(); w?.dispose(); w = null; });

const turns = () => w!.agent.log.filter((x) => x[0] === 'turn').length;
const entries = () => w!.fs.peek(REQ_KEY) ?? '';

/** A chat whose first turn has finished, and a message in it whose thing no tab shows any more. */
async function waitingMessage() {
  const thing = `n~wait-${++n}`;
  w = world();
  const eng: any = await w.dock();
  expect(eng.send('Build me a small dashboard')).toBe(true);
  await w.flush(3000);
  aboutAway(thing);
  expect(eng.send(agentStartText('Read', aboutContext(thing, ['note']), { contextLabel: 'Pricing' })!)).toBe(true);
  await w.flush(1000);
  const row = Object.values(eng.conv.users as Record<string, C.UserMsg>).find((u) => u.state === 'sending')!;
  expect(turns()).toBe(1);
  expect(entries()).toContain(row.key);
  return { eng, thing, id: row.id, key: row.key };
}

describe('a message that waits for the thing it names', () => {
  it('leaves once when a tab shows it again', async () => {
    const { eng, thing, id } = await waitingMessage();
    aboutBack(thing);
    await w!.flush(3000);
    expect(turns()).toBe(2);
    expect(eng.conv.users[id].state).toBe('sent');
  });
  it('is not sent when no tab came back in time, however often that is said', async () => {
    const { eng, thing, id, key } = await waitingMessage();
    vi.advanceTimersByTime(ABOUT_WAIT_MS / 2);
    aboutAway(thing);
    vi.advanceTimersByTime(ABOUT_WAIT_MS / 2);
    await w!.flush(1000);
    expect(turns()).toBe(1);
    expect(eng.conv.users[id]).toMatchObject({ state: 'notSent', reason: 'ask.queuedNext.pageEnded' });
    expect(eng.restorable()).toEqual([id]);
    expect(entries()).not.toContain(key);
  });
  it('in place of an answer: the question is over by then, so it goes as an ordinary message', async () => {
    const thing = `n~wait-${++n}`;
    w = world({ script: [scripts.question] });
    const eng: any = await w.dock();
    eng.setAuto(false);
    eng.send('Add a chart');
    await w.flush(500);
    expect(eng.getSnapshot().skipQuestion).toBeDefined();
    const command = vi.spyOn(w.agent, 'command');
    aboutAway(thing);
    expect(eng.send(agentStartText('Read', aboutContext(thing, ['note']), { contextLabel: 'Pricing' })!)).toBe(true);
    await w.flush(500);
    expect(command).not.toHaveBeenCalled();
    w.agent.declineGates(eng.record.s);
    await w.flush(1000);
    aboutBack(thing);
    await w.flush(3000);
    expect(command.mock.calls.map((c) => c.slice(5)), 'the old question is not answered').toEqual([['wait', undefined]]);
    expect(Object.values(eng.conv.users as Record<string, C.UserMsg>).map((u) => u.state)).toEqual(['sent', 'sent']);
  });
  it('in place of an answer, and a helper asks meanwhile: it goes once as an ordinary message, and the question is free again', async () => {
    const thing = `n~wait-${++n}`;
    w = world({ script: [scripts.question] });
    const eng: any = await w.dock();
    eng.setAuto(false);
    eng.send('Add a chart');
    await w.flush(500);
    const { id, generation } = eng.getSnapshot().skipQuestion ? eng.getSnapshot().gates[0].gate : { id: '', generation: 0 };
    const command = vi.spyOn(w.agent, 'command');
    aboutAway(thing);
    expect(eng.send(agentStartText('Read', aboutContext(thing, ['note']), { contextLabel: 'Pricing' })!)).toBe(true);
    await w.flush(500);
    (w.agent as any).parkGate(eng.record.s, undefined, { k: 'confirm', tool: 'bash', params: { command: 'ls' } }, () => {}, 'helper-9');
    await w.flush(1000);
    expect(eng.getSnapshot().gates).toHaveLength(2);
    aboutBack(thing);
    await w.flush(3000);
    expect(command.mock.calls.map((c) => c.slice(5))).toEqual([['wait', undefined]]);
    expect(eng.answer('Bar', { id, generation }), 'the question can still be answered').not.toBeNull();
    await w.flush(1000);
    expect(eng.getSnapshot().gates.map((x: any) => x.helper)).toEqual([true]);
  });
  it('is not sent when its chat is left, and no entry says that it may have been', async () => {
    const { eng, thing, key } = await waitingMessage();
    eng.newConversation(true);
    await w!.flush(100);
    expect(eng.leftInChat(key)).toBe(true);
    expect(entries()).not.toContain(key);
    aboutBack(thing);
    await w!.flush(1000);
    expect(turns()).toBe(1);
  });
});
