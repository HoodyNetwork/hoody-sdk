// Acceptance: a first message that was not sent, carried along when a page's prompt makes a new conversation: beside a row of unknown
// outcome the person stopped tracking or dismissed, with its picture, after a refusal in its own chat; and what is not carried (a page's
// start with choices of its own). A new conversation's first row takes over no doubt from an earlier one. The rest of the carrying:
// ../unsentPrompt.test.ts.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { resetApproversForTests } from '@kit/agent/approver-live';
import * as A from '../attach';
import * as C from '../conv';
import type { AskEngine } from '../engine';
import * as L from '../logic';
import { REALM, settleReal, slot, users, world, type World } from './env';

let w: World | null = null;
beforeEach(() => { resetApproversForTests(); });
afterEach(() => { w?.dispose(); w = null; resetApproversForTests(); });

const UNSENT = 'typed by hand';
const REFUSE = { status: 400, code: 'bad_request' };
const all = (e: AskEngine) => users(e.getSnapshot(), C);
const rows = (e: AskEngine) => all(e).map((u: any) => [u.text, u.state]);
const wait = async (ms = 1500) => { await w!.flush(ms); await settleReal(5); await w!.flush(ms); };
const bodies = () => w!.agent.log.filter((x) => x[0] === 'create').map((x) => JSON.stringify((x[1] as unknown[])[0]));
const start = (e: AskEngine, text: string, opts?: L.CreateOpts): string[] => { const told: string[] = []; e.queueStart(text, (o) => told.push(o), opts); return told; };
async function dock(o: object): Promise<AskEngine> {
  w = world({ script: Array.from({ length: 4 }, () => [{ k: 'text' as const, text: 'ok' }]), ...o } as any);
  return w.dock();
}

it('a start of unknown outcome stands below the unsent message and the person stopped tracking it: the next prompt is sent, in a new chat, and the unsent message goes along', async () => {
  const e = await dock({ createRefuse: REFUSE, createLost: true });
  e.send(UNSENT);
  await wait();
  expect(rows(e)).toEqual([[UNSENT, 'notSent']]);
  const first = start(e, 'first prompt');
  await wait();
  expect(first).toEqual(['unknown']);
  // Still tracked: nothing goes over it.
  expect(start(e, 'too early')).toEqual(['notSent']);
  e.releaseCreate(e.record!.k1);
  const next = start(e, 'second prompt');
  await wait();
  expect(next).toEqual(['sent']);
  expect(rows(e)).toEqual([[UNSENT, 'notSent'], ['second prompt', 'sent']]);
});

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89];
it('its picture goes along over three prompts, is not let go while it is shown, and is sent with Send again', async () => {
  const e = await dock({ createRefuse: REFUSE });
  const gone: string[] = [];
  e.revokeUrl = (u) => { gone.push(u); };
  const b = new Uint8Array(1200); b.set(PNG);
  e.attach([A.prepare('i1', 'shot.png', b, () => 'blob:i1')], '');
  expect(e.send(UNSENT)).toBe(true);
  await wait();
  expect(rows(e)).toEqual([[UNSENT, 'notSent']]);
  for (const p of ['one', 'two', 'three']) { expect(start(e, p)).toEqual([]); await wait(); }
  expect(rows(e)).toEqual([[UNSENT, 'notSent'], ['three', 'sent']]);
  expect(gone).toEqual([]);
  const row = all(e).find((u: any) => u.text === UNSENT);
  expect(row.imgs).toHaveLength(1);
  e.resend(row.id);
  await wait();
  expect((w!.agent.log.filter((x) => x[0] === 'turn').at(-1)![1] as unknown[])[3]).toHaveLength(1);
});

it('a page\'s start with choices of its own that was not sent is not carried into another chat (it would go there without them); a typed message is', async () => {
  const PAGE = { agent: 'hooks', strict: true, cwd: '/home/user/shop', helperGates: true } as L.CreateOpts;
  const e = await dock({ createRefuse: REFUSE });
  e.send(UNSENT);
  await wait();
  (w!.agent as any).lost.refuse = false;
  start(e, 'make a hook', PAGE);
  await wait();
  expect(rows(e)).toEqual([[UNSENT, 'notSent'], ['make a hook', 'notSent']]);
  start(e, 'What is running?');
  await wait();
  expect(rows(e)).toEqual([[UNSENT, 'notSent'], ['What is running?', 'sent']]);
  expect(all(e).map((u: any) => e.hasOwnChoices(u.id))).toEqual([false, false]);
  const plain = JSON.stringify(L.createBody(REALM, slot.computer, { helperGates: true }));
  expect(bodies()).toEqual([plain, JSON.stringify(L.createBody(REALM, slot.computer, PAGE)), plain]);
});

it('Stop tracking on the lost message itself takes only that one: the unsent message beside it stays and can be sent', async () => {
  const e = await dock({ createRefuse: REFUSE, createLost: true });
  e.send(UNSENT);
  await wait();
  start(e, 'What is running?');
  await wait();
  expect(rows(e)).toEqual([[UNSENT, 'notSent'], ['What is running?', 'unknown']]);
  e.dismiss(all(e).find((u: any) => u.state === 'unknown').id);
  await wait();
  expect(rows(e)).toEqual([[UNSENT, 'notSent']]);
  e.resend(all(e)[0].id);
  await wait();
  expect(rows(e)).toEqual([[UNSENT, 'sent']]);
});

it('a first message refused in its own chat and carried into a new one goes with the first Send again', async () => {
  const e = await dock({ busy: true });
  e.send(UNSENT);
  await wait();
  expect(rows(e)).toEqual([[UNSENT, 'notSent']]);
  expect(e.session()).toBeTruthy();
  (w!.agent as any).o.busy = false;
  e.wantFresh();
  await wait(300);
  expect(rows(e)).toEqual([[UNSENT, 'notSent']]);
  expect(e.session()).toBeNull();
  e.resend(all(e)[0].id);
  await wait();
  expect(rows(e)).toEqual([[UNSENT, 'sent']]);
  expect(bodies()).toHaveLength(2);
});

it('New above a running chat does not lose it: the chat opened from Recent still has it, with Send again', async () => {
  const e = await dock({ createRefuse: REFUSE, shareStore: true });
  e.send(UNSENT);
  await wait();
  start(e, 'What is running?');
  await wait();
  const chat = e.record!.k1;
  e.newConversation();
  await wait();
  expect(rows(e)).toEqual([]);
  e.loadRecent();
  await wait();
  expect(e.openConversation(chat)).toBe(true);
  await wait();
  expect(rows(e)).toContainEqual([UNSENT, 'notSent']);
});

it('a carried message never takes the settings of another chat\'s start whose row had its number', async () => {
  const PAGE = { strict: true, cwd: '/home/user/shop', helperGates: true } as L.CreateOpts;
  const e = await dock({ createRefuse: REFUSE, shareStore: true });
  e.send(UNSENT);
  await wait();
  start(e, 'What is running?');
  await wait();
  const chat = e.record!.k1, id = all(e).find((u: any) => u.text === UNSENT).id;
  e.newConversation();
  start(e, 'look at the shop', PAGE);
  await wait();
  expect(rows(e)).toEqual([['look at the shop', 'sent']]);
  expect(all(e)[0].id).toBe(id);
  e.loadRecent();
  await wait();
  expect(e.openConversation(chat)).toBe(true);
  await wait();
  e.wantFresh();
  await wait(300);
  expect(rows(e)).toEqual([[UNSENT, 'notSent']]);
  expect(e.session()).toBeNull();
  e.resend(all(e)[0].id);
  await wait();
  expect(rows(e)).toEqual([[UNSENT, 'sent']]);
  expect(bodies()).toHaveLength(4);
  expect(bodies().at(-1)).toBe(JSON.stringify(L.createBody(REALM, slot.computer, { helperGates: true })));
  expect(bodies().at(-1)).not.toContain('/home/user/shop');
});

it('after a first message of unknown outcome and New, a typed message that waits for its plan can be taken back to the box', async () => {
  const caps = ['turn_idempotency', 'session_state', 'gate_envelope', 'computer_binding', 'approval_policy', 'acp_default'];
  const e = await dock({ createLost: true, caps, acpDefault: { delegated_agent: 'claude' } });
  e.send('its answer was lost');
  await wait();
  expect(rows(e)).toEqual([['its answer was lost', 'unknown']]);
  e.newConversation();
  await wait();
  (w!.agent as any).o.plans = { claude: { signedIn: false, on: true } };
  expect(e.send('Helo')).toBe(true);
  await wait();
  const u = all(e).at(-1);
  expect(u).toMatchObject({ text: 'Helo', state: 'notSent', reason: 'ask.planOut.claude' });
  expect(e.takeBack(u.id)).toBe('Helo');
});
