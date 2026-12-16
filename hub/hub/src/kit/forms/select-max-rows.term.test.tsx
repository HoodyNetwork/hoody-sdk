// more.term: an open Select draws its own row count when the field passes one (maxRows): End reaches the last of 249
// countries without typing, and no "more match" line shows; a Select that passes none stops at SELECT_MAX_ROWS rows and
// says how many more match.
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { SELECT_MAX_ROWS, Select } from './more';
import type { Option } from './more.pure';

const countries: Option[] = Array.from({ length: 249 }, (_, i) => ({ value: `C${i}`, label: `Country ${String(i).padStart(3, '0')}` }));

function Host({ got, maxRows }: { got: string[]; maxRows?: number }) {
  const [v, setV] = useState<string | undefined>();
  return (
    <FocusRoot>
      <Select label="Country" options={countries} value={v} maxRows={maxRows} onChange={(x) => { got.push(x); setV(x); }} />
    </FocusRoot>
  );
}

test('Select with its own row count: End reaches the last of 249 rows without typing, and Enter picks it', async () => {
  const got: string[] = [];
  const t = await drawTest(<Host got={got} maxRows={countries.length} />, { width: 60, height: 24 });
  t.mockInput.pressTab();
  t.mockInput.pressEnter();
  let f = await t.settle();
  expect(f).toContain('Country 000');
  expect(f).not.toContain('more match');
  // The search line has the focus: ↓ moves to the list, End to its last row.
  t.mockInput.pressArrow('down');
  await t.settle();
  t.mockInput.pressKey('END');
  f = await t.settle();
  expect(f).toContain('Country 248');
  t.mockInput.pressEnter();
  await t.settle();
  expect(got).toEqual(['C248']);
  t.renderer.destroy();
}, 30_000);

test('an ordinary Select stops at the default rows and says how many more match', async () => {
  const got: string[] = [];
  const t = await drawTest(<Host got={got} />, { width: 60, height: 24 });
  t.mockInput.pressTab();
  t.mockInput.pressEnter();
  let f = await t.settle();
  expect(f).toContain(`${249 - SELECT_MAX_ROWS} more match`);
  t.mockInput.pressArrow('down');
  await t.settle();
  t.mockInput.pressKey('END');
  f = await t.settle();
  expect(f).toContain(`Country ${String(SELECT_MAX_ROWS - 1).padStart(3, '0')}`);
  expect(f).not.toContain('Country 248');
  t.mockInput.pressEnter();
  await t.settle();
  expect(got).toEqual([`C${SELECT_MAX_ROWS - 1}`]);
  t.renderer.destroy();
}, 30_000);
