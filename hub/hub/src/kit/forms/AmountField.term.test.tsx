// AmountField.term: the label, the sign before the amount and the code after it, the help line (or the error in its
// place), and the quick picks with the pressed one marked "✓ " (a mark, so it reads in mono). A key press on a pick fills
// the field.
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { focusedNode, getByRole, semanticsOf } from '../../term/prim/semantics';
import { AmountField, type AmountPick } from './AmountField';

const W = { width: 80, height: 12 };
const PICKS: readonly AmountPick[] = [
  { value: '10', label: '$10' },
  { value: '20', label: '$20' },
  { value: '7.50', label: 'Needed · $7.50', wide: true },
];

function Kept({ start = '', got }: { start?: string; got?: string[] }) {
  const [v, setV] = useState(start);
  return (
    <FocusRoot>
      <AmountField label="Amount" value={v} onChange={(x) => { got?.push(x); setV(x); }} sign="$" code="USD" picks={PICKS} picksLabel="Quick amounts" description="From $5.00 to $2,000.00." />
    </FocusRoot>
  );
}

test('draws the label, the sign, the value, the code, the description and the picks; the matching pick is marked', async () => {
  const t = await drawTest(<Kept start="10.00" />, W);
  const f = t.captureCharFrame();
  expect(f).toContain('Amount');
  expect(f).toMatch(/\$ 10\.00\s+USD/);
  expect(f).toContain('From $5.00 to $2,000.00.');
  expect(f).toContain('✓ $10');
  expect(f).toContain('$20');
  expect(f).not.toContain('✓ $20');
  expect(f).toContain('Needed · $7.50');
  expect(f).not.toContain('✓ Needed');
  const tree = semanticsOf(t.renderer);
  expect(getByRole(tree, 'textbox', { name: 'Amount' }).value).toBe('10.00');
  expect(getByRole(tree, 'group', { name: 'Quick amounts' })).toBeTruthy();
  expect(getByRole(tree, 'button', { name: '$10' }).states.pressed).toBe(true);
  expect(getByRole(tree, 'button', { name: '$20' }).states.pressed).toBeFalsy();
  t.renderer.destroy();
});

test('the error is drawn in the description\'s place and the field is invalid', async () => {
  const t = await drawTest(
    <FocusRoot>
      <AmountField label="Amount" value="3" onChange={() => {}} sign="$" code="USD" description="From $5.00 to $2,000.00." errorMessage="Enter at least $5.00." picks={PICKS} />
    </FocusRoot>, W);
  const f = t.captureCharFrame();
  expect(f).toContain('✗ Enter at least $5.00.');
  expect(f).not.toContain('From $5.00 to $2,000.00.');
  // The error sits on the line under the field, above the picks, where the description was.
  const lines = f.split('\n');
  const errorAt = lines.findIndex((l) => l.includes('Enter at least $5.00.'));
  const fieldAt = lines.findIndex((l) => /\$ 3\s+USD/.test(l));
  const picksAt = lines.findIndex((l) => l.includes('$10'));
  expect(fieldAt).toBeGreaterThanOrEqual(0);
  expect(errorAt).toBe(fieldAt + 1);
  expect(picksAt).toBeGreaterThan(errorAt);
  const box = getByRole(semanticsOf(t.renderer), 'textbox', { name: 'Amount' });
  expect(box.states.invalid).toBe(true);
  t.renderer.destroy();
});

test('a key press on a pick fills the field and marks that pick', async () => {
  const got: string[] = [];
  const t = await drawTest(<Kept got={got} />, W);
  for (let i = 0; i < 6 && focusedNode(semanticsOf(t.renderer))?.name !== '$20'; i++) {
    t.mockInput.pressTab();
    await t.settle();
  }
  expect(focusedNode(semanticsOf(t.renderer))?.name).toBe('$20');
  t.mockInput.pressEnter();
  const f = await t.settle();
  expect(got).toEqual(['20']);
  expect(getByRole(semanticsOf(t.renderer), 'textbox', { name: 'Amount' }).value).toBe('20');
  expect(f).toContain('✓ $20');
  expect(f).not.toContain('✓ $10');
  t.renderer.destroy();
});

test('disabled: the picks refuse a press and the field stays as it was', async () => {
  const got: string[] = [];
  const t = await drawTest(
    <FocusRoot>
      <AmountField label="Amount" value="5" onChange={(x) => got.push(x)} picks={PICKS} isDisabled />
    </FocusRoot>, W);
  const tree = semanticsOf(t.renderer);
  expect(getByRole(tree, 'textbox', { name: 'Amount' }).states.disabled).toBe(true);
  expect(getByRole(tree, 'button', { name: '$10' }).states.disabled).toBe(true);
  t.mockInput.pressTab();
  t.mockInput.pressEnter();
  await t.settle();
  expect(got).toEqual([]);
  t.renderer.destroy();
});
