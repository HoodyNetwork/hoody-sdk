// The button under a chosen account in the terminal: "Check again" pressed twice reads once. While the state is read the
// button says so, keeps the keyboard and takes no press; after the answer it offers what the state offers.
import { afterEach, expect, setDefaultTimeout, test } from 'bun:test';
import { useState } from 'react';
import { FocusRoot } from '../../term/prim';
import { act, focusedNode, getByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { MembershipAction } from './Memberships';
import strings from './ModelChooser.strings.en.json';

setDefaultTimeout(30_000);

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);

test('"Check again", then Enter while the state is read: one read, no setup; then the sign-in, on the same button', async () => {
  const did = { reads: 0, setups: 0 };
  let answer: () => void = () => {};
  function Host() {
    const [state, setState] = useState<'unknown' | 'checking' | 'signedOut'>('unknown');
    answer = () => setState('signedOut');
    const recheck = () => { did.reads += 1; setState('checking'); };
    return <MembershipAction member="claude" accounts={{ claude: state, onSetup: () => { did.setups += 1; }, ...(state === 'unknown' ? { recheck } : {}) }} />;
  }
  t = await drawTest(<FocusRoot><Host /></FocusRoot>, { width: 60, height: 8 });
  await t.settle();
  act(getByRole(tree(), 'button', { name: strings['mc.account.retry'] }), 'focus');
  await t.settle();
  t.mockInput.pressEnter();
  expect(await t.settle()).toContain(strings['mc.account.checking']);
  t.mockInput.pressEnter();
  t.mockInput.pressKey(' ');
  await t.settle();
  expect(did).toEqual({ reads: 1, setups: 0 });
  expect(focusedNode(tree())?.name).toBe(strings['mc.account.checking']);
  answer();
  expect(await t.settle()).toContain(strings['mc.account.sign']);
  expect(focusedNode(tree())?.name).toBe(strings['mc.account.sign']);
  expect(did).toEqual({ reads: 1, setups: 0 });
  t.mockInput.pressEnter();
  await t.settle();
  expect(did).toEqual({ reads: 1, setups: 1 });
});
