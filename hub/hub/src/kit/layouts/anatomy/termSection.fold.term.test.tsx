// A folded settings card in the terminal keeps what is in it once it was opened, as the web's does: an answer that comes while it is
// closed is there when it opens again. Closed, nothing in it is drawn or can be reached with Tab.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { Pressable } from '@term/kit';
import { Text } from '@term/prim';
import { focusedNode, semanticsOf } from '../../../term/prim/semantics';
import { drawTest, type TestTerm } from '../../../term/prim/testing';
import { SettingsPage } from '../Layouts';
import { routed } from '../termHarness';
import { __resetKeptScroll } from '../termScroll';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; __resetKeptScroll(); });

let answer: (words: string) => void = () => {};
function Checker() {
  const [said, setSaid] = useState('nothing asked');
  answer = setSaid;
  return <><Text>{said}</Text><Pressable onPress={() => {}} sem={{ name: 'Save' }}><Text>Save</Text></Pressable></>;
}
const focused = () => focusedNode(semanticsOf(t!.renderer as never))?.name;

test('a refusal that comes while the card is closed is shown when it opens again; closed, Tab passes what is in it', async () => {
  const sections = [
    { id: 'plain', title: 'Accounts', content: <Text>two accounts</Text> },
    { id: 'fine', title: 'Advanced', fold: true, content: <Checker /> },
  ];
  t = await drawTest(routed(() => <SettingsPage header={{ title: 'Models' }} sections={sections} />, '/page').element, { width: 120, height: 24 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  expect(focused()).toBe('Advanced');
  t.mockInput.pressEnter();
  expect(await t.settle()).toContain('nothing asked');
  t.mockInput.pressEnter();
  let frame = await t.settle();
  expect(frame).toContain('▸ Advanced');
  expect(frame).not.toContain('nothing asked');
  answer('Not changed: refused');
  frame = await t.settle();
  expect(frame).not.toContain('refused');
  t.mockInput.pressTab();
  await t.settle();
  // Round to the page's menu, the only other stop. (A hidden control with the focus would have no name here.)
  expect(focused()).toBe('Accounts');
  t.mockInput.pressTab({ shift: true });
  await t.settle();
  expect(focused()).toBe('Advanced');
  t.mockInput.pressEnter();
  expect(await t.settle()).toContain('Not changed: refused');
});
