// listMove (layer.tsx), the shell lists' arrow keys, as on the live Hub. A page step that stops on the last pickable
// row when the list ends in a disabled one (KD-M10) is STRUCTURAL-TODO "keys/pointer".
import { expect, test } from 'bun:test';
import { listMove, type PickItem } from './layer';
import { hubKey } from './hubKey';
import type { Key } from '../prim';

const key = (name: string): ReturnType<typeof hubKey> =>
  hubKey({ name, ctrl: false, shift: false, meta: false, option: false, sequence: '', number: false, raw: '', eventType: 'press', source: 'raw' } as unknown as Key);
const items = (n: number, off: readonly number[] = []): PickItem[] =>
  Array.from({ length: n }, (_, i) => ({ id: `r${i}`, label: `Row ${i}`, ...(off.includes(i) ? { disabled: true } : {}) }));

test.todo('keys/pointer: PageDown with a disabled last row: the last pickable row, not where it started');
test.todo('keys/pointer: PageUp with a disabled first row: the first pickable row');

test('a full page step, single steps over a disabled row, and no move past the ends', () => {
  const list = items(20, [3]);
  expect(listMove(key('pagedown'), 0, list)).toBe(9);
  expect(listMove(key('down'), 2, list)).toBe(4);
  expect(listMove(key('up'), 4, list)).toBe(2);
  expect(listMove(key('down'), 19, list)).toBe(19);
  expect(listMove(key('up'), 0, list)).toBe(0);
  expect(listMove(key('home'), 7, list)).toBe(0);
  expect(listMove(key('end'), 7, list)).toBe(19);
  // Nothing pickable: no move.
  expect(listMove(key('down'), 0, items(3, [0, 1, 2]))).toBe(0);
});
