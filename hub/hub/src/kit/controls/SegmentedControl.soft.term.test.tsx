// SegmentedControl.term: a disabled segment that says why (disabledReason) is soft, as on the web. It stays in the
// toolbar's reach (Tab lands on it when it is the entry, the arrows reach it), Enter shows its reason under it, and the
// value never changes; a disabled segment with no reason stays skipped (hard off).
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { SegmentedControl, type SegmentItem } from './SegmentedControl';

const items: SegmentItem[] = [
  { id: 'buy', label: 'Buy a new server' },
  { id: 'up', label: 'Upgrade a server', isDisabled: true, disabledReason: 'Available once you have a paid server.' },
  { id: 'gone', label: 'Gone', isDisabled: true },
];

function P({ got }: { got: string[] }) {
  const [v, setV] = useState<string>('buy');
  return (
    <FocusRoot>
      <SegmentedControl label="What to do" variant="underline" items={items} value={v} onChange={(x) => { got.push(x); setV(x); }} />
    </FocusRoot>
  );
}

test('the soft segment is reached by the arrows, Enter shows its reason, and nothing is chosen', async () => {
  const got: string[] = [];
  const t = await drawTest(<P got={got} />, { width: 80, height: 6 });
  t.mockInput.pressTab();
  t.mockInput.pressArrow('right');
  let f = await t.settle();
  // Arriving on it by keyboard says why already (SoftPress: the focus arrived while it was off).
  expect(f).toContain('Available once you have a paid server.');
  t.mockInput.pressEnter();
  f = await t.settle();
  expect(f).toContain('Available once you have a paid server.');
  expect(got).toEqual([]);
  expect(f).toContain('(•) Buy a new server');
  // The hard-off segment past it is never reached: one more Right keeps the focus (and the tip) on the soft one.
  t.mockInput.pressArrow('right');
  f = await t.settle();
  expect(f).toContain('Available once you have a paid server.');
  t.mockInput.pressArrow('left');
  f = await t.settle();
  expect(f).not.toContain('Available once you have a paid server.');
  expect(got).toEqual([]);
  t.renderer.destroy();
});
