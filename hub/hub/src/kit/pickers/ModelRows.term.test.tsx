// ModelRows in the terminal: the arrows only move between the rows. Choosing a plan's row can start its sign-in, so walking past
// one chooses nothing; Enter and Space choose the row the cursor is on.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { FocusRoot } from '../../term/prim';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { ModelRows } from './ModelRows';
import type { FormRow } from './planRows';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const row = (spec: string, label: string, icon: FormRow['icon']): FormRow => ({ spec, label, icon, mark: 'none', state: 'ready' });
const ROWS = [row('free', 'Hoody Free', 'home'), row('claude', 'Claude', 'claude'), row('gemini', 'Gemini', 'gemini')];

test('the arrows choose nothing; Enter and Space choose the row under the cursor', async () => {
  const picked: string[] = [];
  function Host() {
    const [value, setValue] = useState('free');
    return <FocusRoot><ModelRows label="Model" rows={ROWS} value={value} onPick={(s) => { picked.push(s); setValue(s); }} /></FocusRoot>;
  }
  t = await drawTest(<Host />, { width: 60, height: 14 });
  t.mockInput.pressTab();
  t.mockInput.pressArrow('down');
  t.mockInput.pressArrow('down');
  let frame = await t.settle();
  expect(picked).toEqual([]);
  expect(frame).toContain('(•) Hoody Free');
  t.mockInput.pressEnter();
  frame = await t.settle();
  expect(picked).toEqual(['gemini']);
  expect(frame).toContain('(•) Gemini');
  t.mockInput.pressArrow('up');
  await t.settle();
  expect(picked).toEqual(['gemini']);
  t.mockInput.pressKey(' ');
  await t.settle();
  expect(picked).toEqual(['gemini', 'claude']);
});
