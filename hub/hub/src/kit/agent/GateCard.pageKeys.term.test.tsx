// A page's single keys (its "n" for New) while a waiting card has the keyboard, in a terminal: they do nothing, with the page
// drawn alone and under the shell's keymap. The shell's own keys (`g`, then a page's letter) work from a button as before.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { useEffect } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot, Text, useKeys } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import { Pressable } from '@term/kit';
import { hubKey } from '../../term/shell/hubKey';
import { createShellKeymap, type ShellActions, type ShellKeymap } from '../../term/shell/keymap';
import { claimPageKeyOrder, usePageShortcuts } from '../../shell/pageShortcuts';
import { GateCard, type GateView } from './GateCard';
import { withGateArm } from './gateArm';

const LISTED: GateView = { kind: 'question', risk: '', question: 'Which port?', options: ['3000', '8080'] };
const APPROVAL: GateView = { kind: 'confirm', risk: '', tool: 'bash', params: { command: 'make' } };

const ran: string[] = [];
const decided: string[] = [];
let t: TestTerm | null = null;
let restore: (() => void) | null = null;
beforeEach(() => { ran.length = 0; decided.length = 0; restore = withGateArm(0); });
afterEach(async () => { restore?.(); restore = null; await t?.dispose(); t = null; });

/** The page's keys, and the shell's when there is a keymap, in the shell's order. */
function Keys({ keymap }: { keymap?: ShellKeymap }) {
  useEffect(() => (keymap ? claimPageKeyOrder() : undefined), [keymap]);
  usePageShortcuts(['n', 's'].map((key) => ({ key, label: key, run: () => { ran.push(key); } })));
  useKeys((k) => keymap?.bubble(hubKey(k), false) ?? false);
  return null;
}
async function draw(gate: GateView, keymap?: ShellKeymap): Promise<void> {
  t = await drawTest(
    <FocusRoot {...(keymap ? { guard: keymap.guard } : {})}><OverlayHost><Box dir="column" width={78}>
      <Keys {...(keymap ? { keymap } : {})} />
      <GateCard gate={gate} pending={false} unknown={false} typing={false} onDecide={(c) => decided.push(c)} onAnswer={() => decided.push('answer')} onCheck={() => {}} />
      <Pressable onPress={() => {}} sem={{ name: 'Page button' }}>{() => <Text>Page button</Text>}</Pressable>
    </Box></OverlayHost></FocusRoot>,
    { width: 80, height: 24 },
  );
  await t.settle();
}
const at = (): string | undefined => focusedNode(semanticsOf(t!.renderer as never))?.name;
async function tabTo(name: string): Promise<void> {
  for (let i = 0; i < 9 && at() !== name; i++) { t!.mockInput.pressTab(); await t!.settle(); }
  expect(at()).toBe(name);
}
const key = async (k: string): Promise<void> => { t!.mockInput.pressKey(k); await t!.settle(); };

const shell = (): ShellKeymap => {
  const km = createShellKeymap({ settleMs: 0 });
  km.setActions({
    locked: () => false,
    pages: () => [{ id: 'schedules', path: '/schedules' }, { id: 'notifications', path: '/notifications' }],
    go: (path: string) => { ran.push(`go ${path}`); },
    help: () => { ran.push('help'); },
  } as unknown as ShellActions);
  return km;
};

for (const [where, keymap] of [['the page alone', () => undefined], ['under the shell', shell]] as const) {
  test(`${where}: a page key does nothing at a question's choices and button, and works outside the card`, async () => {
    await draw(LISTED, keymap());
    t!.mockInput.pressTab();
    await t!.settle();
    t!.mockInput.pressArrow('down');
    expect(await t!.settle()).toContain('(•) 8080');
    await key('n');
    await tabTo('Send answer');
    await key('n');
    expect(at()).toBe('Send answer');
    expect(ran).toEqual([]);
    expect(decided).toEqual([]);
    await tabTo('Page button');
    await key('n');
    expect(ran).toEqual(['n']);
  });

  test(`${where}: at an approval's button a page key does nothing, and n is still the card's Deny`, async () => {
    await draw(APPROVAL, keymap());
    await tabTo('Deny');
    await key('s');
    expect(ran).toEqual([]);
    expect(decided).toEqual([]);
    await tabTo('Copy');
    await tabTo('Deny');
    await key('n');
    expect(ran).toEqual([]);
    expect(decided).toEqual(['deny']);
  });
}

test("the shell's own keys still work from a card's button", async () => {
  await draw(LISTED, shell());
  t!.mockInput.pressTab();
  await t!.settle();
  t!.mockInput.pressArrow('down');
  await t!.settle();
  await tabTo('Send answer');
  await key('g');
  await key('s');
  await key('?');
  expect(ran).toEqual(['go /schedules', 'help']);
});
