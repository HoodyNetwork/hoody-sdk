// The terminal's chat after a message failed, was sent again and is answered: nothing below the answer says that it failed. The rules:
// engine.sentAgain.test.ts; the web page and the panel: conversation.page.test.tsx, dock.parity.test.tsx.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { SessionView } from '@kit/agent/SessionView';
import { installShared, SHARED_NAMES } from '../core/session';
import { Box, FocusRoot } from '../term/prim';
import { drawTest } from '../term/prim/testing';
import { namesTurns } from './accept/namesTurns';
import { AskEngine } from './engine';
import { FakeAgent, manualClock } from './fake';
import { engineSource } from './source';
import strings from './strings.en.json';

// Core reads who is signed in from the stored session: here nobody.
beforeAll(() => installShared(Object.fromEntries([...SHARED_NAMES, 'readAccessToken'].map((n) => [n, () => null])) as unknown as Parameters<typeof installShared>[0]));
afterAll(() => installShared(null));

test('failed, sent again, answered: the answer is the last thing', async () => {
  const account = '64f0ada00000000000000001', realm = 'f1f1f1f1f1f1f1f1f1f1f1f1';
  const slot = { account, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm, name: 'atlas' };
  const clock = manualClock();
  const agent = new FakeAgent({ account, pace: 10, realms: [realm], script: [[{ k: 'fail', code: 'unavailable' }], [{ k: 'text', text: 'The disk is 41 % full.' }]] }, clock);
  namesTurns(agent);
  const engine = new AskEngine(slot, agent, { read: () => ({ v: 1, a: {} }), write() {} }, clock);
  const source = engineSource({ current: () => engine, release: () => engine.end() }, { computer: 'atlas.tlas', realm, sid: '' }, () => ({ computer: 'atlas', realm: 'Personal' }));
  const flush = async (ms: number) => { for (let left = ms; left > 0; left -= 10) { for (let k = 0; k < 20; k++) { await Promise.resolve(); clock.run(0); } clock.run(10); } };
  const frame = async () => {
    const view = source.snapshot();
    const t = await drawTest(<FocusRoot><Box dir="column" width={90} height={44}>
      <SessionView source={{ ...source, snapshot: () => view }} size="s" typing={false} />
    </Box></FocusRoot>, { width: 90, height: 44 });
    try { return await t.settle(); } finally { t.renderer.destroy(); }
  };
  engine.open();
  await flush(200);
  engine.send('Check the disk');
  await flush(3000);
  const last = source.snapshot().blocks.findLast((b) => b.k === 'line');
  const says = last?.k === 'line' ? last.text : '';
  expect(says).not.toBe('');
  const words = (f: string) => f.replace(/[│┃|█▌▐]/g, ' ').replace(/\s+/g, ' ');
  expect(words(await frame())).toContain(says.slice(0, 30));
  void engine.retryMsg(Object.keys(engine.getSnapshot().conv.users).at(-1)!);
  await flush(5000);
  const after = words(await frame());
  const answer = after.lastIndexOf('The disk is 41 % full.');
  expect(answer, after).toBeGreaterThan(-1);
  expect(after.slice(answer), after).not.toContain(says.slice(0, 30));
  expect(after.slice(answer), after).not.toContain('Check the disk');
  expect(after, after).not.toContain(strings['ask.visitHelp']);
  source.release();
});
