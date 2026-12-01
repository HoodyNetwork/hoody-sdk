// A Bot's Details panel, closed from its own Close: the button goes with the panel, so the keyboard goes back to the
// header's Details button that opened it. It was left on nothing: the next Tab started from the middle of the log.
// Opened again and closed from the header's button, the keyboard stays on that button each time.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';
import { focusedNode, semanticsOf } from '../../../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const focused = (): string => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return focusedNode(semanticsOf({ root: r.root, stdin: r.stdin }))?.name ?? '';
};

test('closing Details (its own Close, then the header button) keeps the keyboard on the Details button, every time', async () => {
  s = await renderPage({ page: 'bots', path: '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief', cols: 120, rows: 40, settleMs: 3000 });
  for (let i = 0; i < 80 && focused() !== 'Details'; i++) await s.keys.press('tab');
  expect(focused()).toBe('Details');
  await s.keys.press('return');
  await s.settle();
  // The header's button now reads "Close details" and keeps the keyboard; the panel's own Close is the next control
  // of that name.
  expect(focused()).toBe('Close details');
  await s.keys.press('tab');
  for (let i = 0; i < 80 && focused() !== 'Close details'; i++) await s.keys.press('tab');
  expect(focused()).toBe('Close details');
  expect(await s.settle()).toContain('Last active');
  await s.keys.press('return');
  const after = await s.settle();
  expect(after).not.toContain('Last active');
  expect(focused()).toBe('Details');
  // Again, and closed from the header's own button this time: every open and close keeps the keyboard on the button.
  await s.keys.press('return');
  expect(await s.settle()).toContain('Last active');
  expect(focused()).toBe('Close details');
  await s.keys.press('return');
  expect(await s.settle()).not.toContain('Last active');
  expect(focused()).toBe('Details');
  await s.keys.press('return');
  expect(await s.settle()).toContain('Last active');
  expect(focused()).toBe('Close details');
  expect(s.failures).toEqual([]);
}, 180_000);
