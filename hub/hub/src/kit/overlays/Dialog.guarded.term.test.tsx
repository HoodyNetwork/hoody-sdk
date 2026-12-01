// A guarded dialog (danger or alertdialog) never opens on its action, also when Cancel cannot take the focus.
//  1. A check is reading (Cancel and × off): nothing is focused, Enter presses nothing; once the check is done Cancel
//     has the focus and Enter cancels.
//  2. An alertdialog with no Cancel: nothing is focused and Enter presses nothing; Tab reaches the action.
//  3. A danger dialog with no Cancel: the same.
//  4. An ordinary dialog with no Cancel still honours initialFocus="primary" (as on the web).
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { Dialog } from './Dialog';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

async function draw(el: React.ReactElement): Promise<TestTerm> {
  t = await drawTest(<FocusRoot><OverlayHost>{el}</OverlayHost></FocusRoot>, { width: 80, height: 24 });
  await t.settle();
  await new Promise((r) => setTimeout(r, 30));
  await t.settle();
  return t;
}
async function enter(): Promise<void> { t!.mockInput.pressEnter(); await t!.settle(); await t!.settle(); }

function Checking({ log, api }: { log: string[]; api: { done: () => void } }) {
  const [checking, setChecking] = useState(true);
  api.done = () => setChecking(false);
  return (
    <Dialog isOpen onOpenChange={(o) => log.push(`open:${o}`)} title="Delete atlas" tone="danger" primaryLabel="Delete"
      onPrimary={() => log.push('DELETE')} onCheck={() => undefined} checking={checking} />
  );
}
test('a check is reading: opens with nothing focused, Enter deletes nothing; then Cancel has the focus', async () => {
  const log: string[] = [];
  const api = { done: () => {} };
  await draw(<Checking log={log} api={api} />);
  await enter();
  expect(log).toEqual([]);
  api.done();
  await t!.settle(); await t!.settle();
  await enter();
  expect(log).toEqual(['open:false']);
});

for (const [name, props] of [
  ['an alertdialog with no Cancel', { role: 'alertdialog' as const }],
  ['a danger dialog with no Cancel', { tone: 'danger' as const }],
] as const) {
  test(`${name}: opens with nothing focused, Enter presses nothing, Tab reaches the action`, async () => {
    const log: string[] = [];
    await draw(<Dialog isOpen onOpenChange={() => undefined} title="Password changed" primaryLabel="Sign in again" onPrimary={() => log.push('PRIMARY')} hideCancel isDismissable={false} {...props} />);
    await enter();
    expect(log).toEqual([]);
    t!.mockInput.pressTab();
    await t!.settle();
    await enter();
    expect(log).toEqual(['PRIMARY']);
  });
}

test('an ordinary dialog with no Cancel still opens on its primary when it asks for it', async () => {
  const log: string[] = [];
  await draw(<Dialog isOpen onOpenChange={() => undefined} title="Password changed" primaryLabel="Sign in again" onPrimary={() => log.push('PRIMARY')} hideCancel isDismissable={false} initialFocus="primary" />);
  await enter();
  expect(log).toEqual(['PRIMARY']);
});
