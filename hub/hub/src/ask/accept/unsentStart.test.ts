// Acceptance: a page's start with choices of its own whose chat was made and whose message was then refused. The page was told of the
// chat and let its draft go, so the text stands only in that chat: the next start leaves it there. Where no chat was made: unsentCarried.test.ts.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { resetApproversForTests } from '@kit/agent/approver-live';
import * as C from '../conv';
import type { AskEngine } from '../engine';
import * as L from '../logic';
import { REALM, settleReal, slot, users, world, type World } from './env';

let w: World | null = null;
beforeEach(() => { resetApproversForTests(); });
afterEach(() => { w?.dispose(); w = null; resetApproversForTests(); });

const PAGE = { cwd: '/home/user/shop', strict: true, helperGates: true } as L.CreateOpts;
const asked = (route: string) => w!.agent.log.filter((x) => x[0] === route).map((x) => x[1] as unknown[]);
const rows = (e: AskEngine) => users(e.getSnapshot(), C).map((u: any) => [u.text, u.state]);
const wait = async (ms = 1500) => { await w!.flush(ms); await settleReal(5); await w!.flush(ms); };

it('the next start leaves the refused text in its own chat, with Send again, and does not carry it', async () => {
  w = world({ script: Array.from({ length: 4 }, () => [{ k: 'text' as const, text: 'ok' }]), busy: true, shareStore: true } as any);
  const e = await w.dock();
  e.queueStart('look at the shop', () => {}, PAGE);
  await wait();
  expect(rows(e)).toEqual([['look at the shop', 'notSent']]);
  expect(e.session()).toBeTruthy();
  const chat = e.record!.k1, sid = e.session();
  (w.agent as any).o.busy = false;
  e.queueStart('What is running?', () => {});
  await wait();
  expect(rows(e)).toEqual([['What is running?', 'sent']]);
  e.loadRecent();
  await wait();
  expect(e.openConversation(chat)).toBe(true);
  await wait();
  expect(rows(e)).toContainEqual(['look at the shop', 'notSent']);
  // Opened again it is still the start with its own choices (the second chat's first row took its number): not carried either.
  e.queueStart('And the logs?', () => {});
  await wait();
  expect(rows(e)).toEqual([['And the logs?', 'sent']]);
  expect(e.openConversation(chat)).toBe(true);
  await wait();
  expect(rows(e)).toContainEqual(['look at the shop', 'notSent']);
  // Send again goes to the chat that was made with the folder and Strict: one chat for each of the three starts, none for this.
  e.resend(users(e.getSnapshot(), C).find((u: any) => u.text === 'look at the shop').id);
  await wait();
  expect(rows(e)).toContainEqual(['look at the shop', 'sent']);
  expect(asked('turn').at(-1)!.slice(0, 2)).toEqual([sid, 'look at the shop']);
  expect(asked('create').map((x) => x[0])).toHaveLength(3);
  expect(JSON.stringify(asked('create')[0]![0])).toBe(JSON.stringify(L.createBody(REALM, slot.computer, PAGE)));
});
