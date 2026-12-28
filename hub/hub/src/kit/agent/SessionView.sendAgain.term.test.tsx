// A turn that stopped on the plan's sign-in: its Retry stands at the host's part under the failure, called Send again, and one
// press sends the message again. The terminal left it as "Retry" at the message above and handed the host neither a button nor the
// words, so "Claude is ready." stood there with nothing to press.
import { expect, test } from 'bun:test';
import { useState, type ReactElement } from 'react';
import { Box, FocusRoot, Text } from '../../term/prim';
import { getAllByRole, queryAllByRole, queryByRole, semanticsOf } from '../../term/prim/semantics';
import { drawTest } from '../../term/prim/testing';
import { SessionView } from './SessionView';
import { scriptedSource } from './scriptedSource.fixture';
import type { ConvBlock, SignInTurn } from './source';

const user = (o: Partial<Extract<ConvBlock, { k: 'user' }>> = {}): ConvBlock =>
  ({ k: 'user', key: 'u', operation: 'op', text: 'Run it once now', at: 1000, req: { key: 'u', kind: 'message' }, actions: ['retry'], ...o });
const failed = (o: Partial<Extract<ConvBlock, { k: 'line' }>> = {}): ConvBlock =>
  ({ k: 'line', key: 'l', operation: 'op', text: 'There is no answer.', tone: 'bad', end: { state: 'failed', code: 'auth' }, signIn: true, ...o });

async function mount(blocks: ConvBlock[], host: boolean, part?: (turn: SignInTurn) => ReactElement) {
  const sent: string[] = [], turns: SignInTurn[] = [];
  const src = scriptedSource([]);
  let snap = { ...src.snapshot(), blocks };
  const hear = new Set<() => void>();
  const say = (next: ConvBlock[]) => { snap = { ...snap, blocks: next }; for (const f of [...hear]) f(); };
  Object.assign(src, { snapshot: () => snap, subscribe: (f: () => void) => { hear.add(f); return () => { hear.delete(f); }; }, can: () => ({ ok: true }), retry: async (p: { key: string }) => { sent.push(p.key); return { k: 'done' }; } });
  const signIn = (turn: SignInTurn) => { turns.push(turn); return part ? part(turn) : <Box dir="column"><Text>Claude is ready.</Text>{turn.again}</Box>; };
  const t = await drawTest(<FocusRoot><SessionView source={src} size="l" typing {...(host ? { signIn } : {})} /></FocusRoot>, { width: 80, height: 24 });
  const frame = await t.settle();
  return { t, sent, turns, frame, say, tree: () => semanticsOf(t.renderer as never) };
}

test('Send again stands under "Claude is ready.", once, and one press sends the message again', async () => {
  const { t, sent, turns, frame, tree } = await mount([user({ key: 'u0', operation: 'op0', text: 'Before', at: 5, actions: [] }), user(), failed()], true);
  expect(turns.at(-1)).toMatchObject({ code: 'auth', text: 'Run it once now' });
  expect(getAllByRole(tree(), 'button', { name: 'Send again' })).toHaveLength(1);
  expect(queryByRole(tree(), 'button', { name: 'Retry' })).toBeNull();
  expect(frame.indexOf('Send again')).toBeGreaterThan(frame.indexOf('Claude is ready.'));
  for (let i = 0; i < 12 && !sent.length; i++) {
    t.mockInput.pressTab();
    await t.settle();
    const at = getAllByRole(tree(), 'button', { name: 'Send again' })[0]!;
    if (at.states.focused) { t.mockInput.pressEnter(); await t.settle(); }
  }
  expect(sent).toEqual(['u']);
  t.renderer.destroy();
});

test('once the host says that it is put right, the line that said it cannot work is gone', async () => {
  const { t, turns, frame, tree } = await mount([user(), failed()], true);
  expect(frame).toContain('There is no answer.');
  turns.at(-1)!.onOver!(true);
  const after = await t.settle();
  expect(after).not.toContain('There is no answer.');
  expect(after).toContain('Claude is ready.');
  expect(getAllByRole(tree(), 'button', { name: 'Send again' })).toHaveLength(1);
  t.renderer.destroy();
});

test('another failure in the same row: its line stands there again, and the host is told of another failure', async () => {
  const { t, turns, say } = await mount([user(), failed()], true);
  const first = turns.at(-1)!.failure;
  turns.at(-1)!.onOver!(true);
  expect(await t.settle()).not.toContain('There is no answer.');
  // The same turn drawn again is the same failure: its line stays away.
  say([user(), failed()]);
  expect(await t.settle()).not.toContain('There is no answer.');
  expect(turns.at(-1)!.failure).toBe(first);
  say([user({ operation: 'op2' }), failed({ operation: 'op2' })]);
  expect(await t.settle()).toContain('There is no answer.');
  expect(turns.at(-1)!.failure).not.toBe(first);
  t.renderer.destroy();
});

test('without a part for the sign-in Retry stays at the message', async () => {
  const { t, tree } = await mount([user(), failed()], false);
  expect(getAllByRole(tree(), 'button', { name: 'Retry' })).toHaveLength(1);
  expect(queryByRole(tree(), 'button', { name: 'Send again' })).toBeNull();
  t.renderer.destroy();
});

test('a failure of another turn takes no Retry away from the message', async () => {
  const { t, turns, tree } = await mount([user(), failed({ operation: 'other' })], true);
  // Nor its words: that message is not what failed here, and may have been answered long ago.
  expect(turns.at(-1)).toMatchObject({ again: null, text: '' });
  expect(getAllByRole(tree(), 'button', { name: 'Retry' })).toHaveLength(1);
  t.renderer.destroy();
});

test('while the host still asks for the sign-in, Retry stays at the message; it goes when Send again comes, and comes back with the question', async () => {
  let ask: (on: boolean) => void = () => undefined;
  function Host({ turn }: { turn: SignInTurn }) {
    const [asks, setAsks] = useState(true);
    ask = setAsks;
    return <Box dir="column">{asks ? <Text>Sign in again</Text> : turn.again}</Box>;
  }
  const { t, tree } = await mount([user(), failed()], true, (turn) => <Host turn={turn} />);
  const buttons = () => ['Retry', 'Send again'].map((name) => queryAllByRole(tree(), 'button', { name }).length);
  expect(buttons()).toEqual([1, 0]);
  ask(false);
  await t.settle();
  expect(buttons()).toEqual([0, 1]);
  ask(true);
  await t.settle();
  expect(buttons()).toEqual([1, 0]);
  t.renderer.destroy();
});
