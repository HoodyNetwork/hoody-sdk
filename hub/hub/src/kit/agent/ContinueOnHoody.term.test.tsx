// ContinueOnHoody.term: under a turn that met its model's limit the terminal offers the same way on, reached by keyboard; one Enter makes
// one new chat, and nothing happens without it.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { installShared } from '../../core/session';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import { ContinueOnHoody, continueOnHoodyItems } from './ForkMenu';
import type { CapFacts } from './capability';
import { SessionView } from './SessionView';
import type { ConvSnapshot, ConversationSource } from './source';

const facts: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' }, completedTurns: 1,
};
const SNAP: ConvSnapshot = {
  facts, title: 'Fix it', gates: [], meta: { computer: 'atlas', realm: 'Work', status: 'idle' },
  blocks: [{ k: 'user', key: 'u1', text: 'Go on', at: 1000 }, { k: 'line', key: 'l1', text: 'The model is busy or at its limit.', tone: 'bad', limit: true }],
};

// The press remembers who is signed in, which core reads from the stored session: here nobody.
beforeAll(() => {
  const none = () => null;
  installShared({ storedSession: none, readAccessToken: none, sessionTokenUid: none, sessionTokenSid: none } as unknown as Parameters<typeof installShared>[0]);
});
afterAll(() => installShared(null));

test('Continue on Hoody stands under the limit line and one Enter continues once', async () => {
  let made = 0;
  const opened: string[] = [];
  const use = continueOnHoodyItems({
    source: () => ({ can: () => ({ ok: true }), continueOnHoody: async () => { made += 1; return { k: 'opened', sid: 'new' }; }, forks: () => [] }),
    open: (sid) => { opened.push(sid); return true; },
  });
  const source: ConversationSource = { kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's' }, snapshot: () => SNAP, subscribe: () => () => {}, watch: () => {}, can: () => ({ ok: false, reason: 'read_only' }) };
  const t = await drawTest(
    <FocusRoot><Box dir="column" width={78} height={22}><SessionView source={source} size="m" limitOffer={<ContinueOnHoody use={use} reading={null} />} /></Box></FocusRoot>,
    { width: 80, height: 24 },
  );
  const f = await t.settle();
  expect(f).toContain('The model is busy or at its limit.');
  expect(f.replace(/[\s│┃|]+/g, ' ')).toContain('This chat stays as it is.');
  expect(f).toContain('Continue on Hoody');
  expect(made).toBe(0);
  for (let i = 0; i < 8 && focusedNode(semanticsOf(t.renderer as never))?.name !== 'Continue on Hoody'; i++) { t.mockInput.pressTab(); await t.settle(); }
  expect(focusedNode(semanticsOf(t.renderer as never))?.name).toBe('Continue on Hoody');
  t.mockInput.pressEnter();
  await t.settle();
  expect(made).toBe(1);
  expect(opened).toEqual(['new']);
  t.renderer.destroy();
});
