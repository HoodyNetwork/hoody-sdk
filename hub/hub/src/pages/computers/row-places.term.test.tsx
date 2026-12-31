// The row menu of a computer in the terminal leads to its other places too: an agent on it, and its files.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const focused = (p: PageSession): string => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return focusedNode(semanticsOf({ root: r.root, stdin: r.stdin }))?.name ?? '';
};
/** Opens the menu of the first row, goes `down` so many entries and presses the one it stands on. */
async function press(down: number) {
  s = await renderPage({ page: 'computers', path: '/computers', fx: null, cols: 120, rows: 50 });
  await s.settle();
  await s.keys.press('.');
  for (let i = 0; i < down; i++) await s.keys.press('down');
  const on = focused(s);
  await s.keys.press('enter');
  const frame = await s.settle();
  expect(s.failures).toEqual([]);
  expect(s.trapsAt).toEqual([]);
  return { on, frame };
}

test('the agent stands behind the terminal, and opens for that computer', async () => {
  const { on, frame } = await press(1);
  expect(on).toBe('Ask an agent about atlas');
  expect(frame).not.toContain('could not be drawn');
  expect(frame).toMatch(/atlas/);
}, 240_000);

test('its files open on that computer', async () => {
  const { on, frame } = await press(2);
  expect(on).toBe('Open files');
  expect(frame).toContain('▌Files');
  expect(frame).not.toContain('could not be drawn');
}, 240_000);
