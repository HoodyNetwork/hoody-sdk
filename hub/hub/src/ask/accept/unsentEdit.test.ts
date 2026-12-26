// Acceptance: Edit on a first message that was not sent, where no chat exists yet. With pictures it works while another first message is
// on its way, and a full box says which picture had no room; the words of a page's start with choices of its own never go to the box,
// where they would be sent without them.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { resetApproversForTests } from '@kit/agent/approver-live';
import * as A from '../attach';
import * as C from '../conv';
import type { AskEngine } from '../engine';
import type * as L from '../logic';
import { settleReal, users, world, type World } from './env';

let w: World | null = null;
beforeEach(() => { resetApproversForTests(); });
afterEach(() => { w?.dispose(); w = null; resetApproversForTests(); });

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89];
const picture = (id: string) => { const b = new Uint8Array(1200); b.set(PNG); return A.prepare(id, `${id}.png`, b, () => `blob:${id}`); };
const wait = async (ms = 1500) => { await w!.flush(ms); await settleReal(5); await w!.flush(ms); };
const all = (e: AskEngine) => users(e.getSnapshot(), C) as any[];

/** A first message whose picture the agent refused, carried into a new conversation that has no chat yet. */
async function refusedPicture(): Promise<AskEngine> {
  w = world({ script: [[{ k: 'text' as const, text: 'ok' }]] } as any);
  const e = await w.dock();
  const turn = (w.agent as any).turn;
  (w.agent as any).turn = () => Promise.reject({ status: 400, code: 'bad_request' });
  e.attach([picture('shot')], '');
  expect(e.send('what is wrong here')).toBe(true);
  await wait();
  (w.agent as any).turn = turn;
  e.wantFresh();
  await wait(300);
  expect(e.session()).toBeNull();
  expect(all(e)).toMatchObject([{ text: 'what is wrong here', state: 'notSent' }]);
  return e;
}

it('Edit brings the text and the picture back while another first message is on its way', async () => {
  const e = await refusedPicture();
  (w!.agent as any).create = () => new Promise(() => {});
  expect(e.send('And the logs?')).toBe(true);
  await wait(300);
  expect(e.session()).toBeNull();
  expect(all(e).map((u) => [u.text, u.state])).toEqual([['what is wrong here', 'notSent'], ['And the logs?', 'sending']]);
  expect(e.takeBack(all(e)[1].id)).toBeNull();
  expect(e.takeBack(all(e)[0].id)).toBe('what is wrong here');
  expect(e.getSnapshot().att.items.map((i) => i.name)).toEqual(['shot.png']);
  expect(all(e).map((u) => u.text)).toEqual(['And the logs?']);
});

it('no room in the box: the message and the box stay as they are, and the box names the picture', async () => {
  const e = await refusedPicture();
  e.attach(Array.from({ length: A.IMG_MAX }, (_, i) => picture(`own${i}`)), '');
  expect(e.takeBack(all(e)[0].id)).toBeNull();
  expect(all(e)).toMatchObject([{ text: 'what is wrong here', state: 'notSent' }]);
  expect(e.getSnapshot().att.items).toHaveLength(A.IMG_MAX);
  expect(e.getSnapshot().att.refused).toMatchObject([{ key: 'ask.attImgMany', name: 'shot.png' }]);
});

it('a start that waits for its plan keeps its words: they are never sent from the box without its choices', async () => {
  w = world({ script: [[{ k: 'text' as const, text: 'ok' }]], plans: { claude: { signedIn: false, on: true } } } as any);
  const e = await w.dock();
  e.queueStart('look at the shop', () => {}, { cwd: '/home/user/shop', strict: true, claude: { model: '' } } as unknown as L.CreateOpts);
  await wait(2500);
  expect(all(e)).toMatchObject([{ text: 'look at the shop', state: 'notSent', reason: 'ask.planOut.claude', ownChoices: true }]);
  expect(e.takeBack(all(e)[0].id)).toBeNull();
  expect(all(e)).toHaveLength(1);
});
