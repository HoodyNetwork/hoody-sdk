// Acceptance: a first message whose picture the agent refused, carried into a new conversation by a page's prompt. Send again is not
// offered for it (the same picture would be refused again), so Edit must take it back to the box there too, picture and all.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { resetApproversForTests } from '@kit/agent/approver-live';
import * as A from '../attach';
import * as C from '../conv';
import { settleReal, users, world, type World } from './env';

let w: World | null = null;
beforeEach(() => { resetApproversForTests(); });
afterEach(() => { w?.dispose(); w = null; resetApproversForTests(); });

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89];
const wait = async (ms = 1500) => { await w!.flush(ms); await settleReal(5); await w!.flush(ms); };

it('Edit takes the text and the picture back to the box after the message was carried into a new conversation', async () => {
  w = world({ script: [[{ k: 'text' as const, text: 'ok' }]] } as any);
  const e = await w.dock();
  (w.agent as any).turn = () => Promise.reject({ status: 400, code: 'bad_request' });
  const b = new Uint8Array(1200); b.set(PNG);
  e.attach([A.prepare('i1', 'shot.png', b, () => 'blob:i1')], '');
  expect(e.send('what is wrong here')).toBe(true);
  await wait();
  const all = () => users(e.getSnapshot(), C) as any[];
  expect(all()).toMatchObject([{ text: 'what is wrong here', state: 'notSent', reason: 'ask.attRefused' }]);
  e.wantFresh();
  await wait(300);
  expect(e.session()).toBeNull();
  expect(all()).toHaveLength(1);
  expect(e.takeBack(all()[0].id)).toBe('what is wrong here');
  expect(e.getSnapshot().att.items.map((i) => i.name)).toEqual(['shot.png']);
  expect(all()).toEqual([]);
});
