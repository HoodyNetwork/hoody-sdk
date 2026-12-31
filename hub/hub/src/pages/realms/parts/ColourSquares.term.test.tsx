import { REALM_PALETTE } from '@core';
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../../term/prim/testing';
import { ColourSquares, realmStyle } from './ColourSquares';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

test('every colour of a realm stands there by its name, and one is marked as chosen', async () => {
  t = await drawTest(<ColourSquares label="Color" value="green" onChange={() => {}} labelOf={(c) => `is-${c}`} />, { width: 60, height: 12 });
  const f = await t.settle();
  expect(f).toContain('Color');
  for (const c of REALM_PALETTE) expect(f).toContain(`is-${c}`);
  expect(f).toMatch(/✓[^\]]*is-green/);
  expect(f.match(/✓/g)).toHaveLength(1);
});

test('a card has no coloured edge in the terminal', () => {
  expect(realmStyle('green')).toBeUndefined();
});
