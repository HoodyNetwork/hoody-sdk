// Acceptance: a page's start with Strict was refused and no chat was made; a typed message then makes one. The start's row stands in that
// chat, which does not have Strict: it is never sent there, whoever asks, and it says why. Before any chat is made, Send again still
// makes the start's own chat with all its choices.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { resetApproversForTests } from '@kit/agent/approver-live';
import * as C from '../conv';
import type { AskEngine } from '../engine';
import * as L from '../logic';
import { actionsOf, canResend } from '../rowActions';
import { convSnapshot } from '../source';
import strings from '../strings.en.json';
import { REALM, settleReal, slot, users, world, type World } from './env';

let w: World | null = null;
beforeEach(() => { resetApproversForTests(); });
afterEach(() => { w?.dispose(); w = null; resetApproversForTests(); });

const PAGE = { cwd: '/home/user/shop', strict: true, helperGates: true } as L.CreateOpts;
const STRICT = JSON.stringify(L.createBody(REALM, slot.computer, PAGE));
const wait = async (ms = 1500) => { await w!.flush(ms); await settleReal(5); await w!.flush(ms); };
const asked = (route: string) => w!.agent.log.filter((x) => x[0] === route).map((x) => x[1] as unknown[]);
const rows = (e: AskEngine) => users(e.getSnapshot(), C).map((u: any) => [u.text, u.state]);
const row = (e: AskEngine) => users(e.getSnapshot(), C).find((u: any) => u.text === 'look at the shop') as C.UserMsg;

async function refusedStart(): Promise<AskEngine> {
  w = world({ script: Array.from({ length: 4 }, () => [{ k: 'text' as const, text: 'ok' }]), createRefuse: { status: 400, code: 'bad_request' } } as any);
  const e = await w.dock();
  e.queueStart('look at the shop', () => {}, PAGE);
  await wait();
  expect(rows(e)).toEqual([['look at the shop', 'notSent']]);
  expect(e.session()).toBeNull();
  return e;
}

it('a refused Strict start is never sent into the chat a typed message made: no Send again, nothing goes, and it says why', async () => {
  const e = await refusedStart();
  expect(e.send('What is running?')).toBe(true);
  await wait();
  expect(rows(e)).toEqual([['look at the shop', 'notSent'], ['What is running?', 'sent']]);
  expect(e.session()).toBeTruthy();
  const turns = asked('turn').length;
  e.resend(row(e).id);
  await wait();
  expect(asked('turn')).toHaveLength(turns);
  expect(asked('create')).toHaveLength(2);
  expect(row(e)).toMatchObject({ state: 'notSent', reason: 'ask.otherChat' });
  expect(canResend(row(e))).toBe(false);
  expect(actionsOf(row(e), null)).toEqual([]);
  const shown = convSnapshot(e.getSnapshot(), { computer: 'atlas', realm: 'Personal' }, 0).blocks.find((b: any) => b.k === 'user' && b.text === 'look at the shop') as any;
  expect(shown.note).toEqual({ text: strings['ask.otherChat'], bad: true });
});

it('with no chat made yet, Send again makes the start\'s own chat, with Strict and its folder', async () => {
  const e = await refusedStart();
  expect(canResend(row(e))).toBe(true);
  e.resend(row(e).id);
  await wait();
  expect(rows(e)).toEqual([['look at the shop', 'sent']]);
  expect(asked('create').map((x) => JSON.stringify(x[0]))).toEqual([STRICT, STRICT]);
  // Written out, not only as the program's own function makes it.
  for (const [body] of asked('create')) expect(body).toMatchObject({ approval: { mode: 'always' }, cwd: '/home/user/shop' });
});
