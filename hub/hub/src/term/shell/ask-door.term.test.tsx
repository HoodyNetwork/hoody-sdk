// The Ask pane is an area of the Tab and F6 cycle (120 columns and wider, where it sits beside the page).
//  1. Esc leaves the pane; Tab from the page's last stop enters it at its first stop; Shift-Tab from that stop goes
//     back to the page; Tab past the pane's last stop goes on to the next area.
//  2. Shift-Tab from the screen's first stop enters the pane at its last stop.
//  3. Esc after a Tab entry gives the focus back to the page control it came from.
//  4. Alt+J enters a pane that is open but was left, and closes it only from inside.
//  5. The pane closed from inside after a Tab entry: the focus is back on a page control, never on nothing.
import { afterEach, expect, setDefaultTimeout, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, semanticsOf } from '../prim/semantics';
import { topKeySource } from '../prim/Overlay';

setDefaultTimeout(240_000);

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const named = (p: PageSession): string => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return focusedNode(semanticsOf({ root: r.root, stdin: r.stdin }))?.name ?? '';
};
/** True while the pane has the keys. */
const inPane = (p: PageSession): boolean => topKeySource(p.renderer as never) !== null;
async function step(p: PageSession, key: string, mods?: Record<string, boolean>): Promise<void> { await p.keys.press(key, mods as never); await p.settle(); }
async function open(): Promise<PageSession> {
  s = await renderPage({ page: 'schedules', cols: 120, rows: 40 });
  await s.settle();
  await step(s, 'j', { meta: true });
  expect(inPane(s)).toBe(true);
  return s;
}
/** Tab (or Shift-Tab) until the pane has the keys or lost them; the names passed on the way. */
async function walk(p: PageSession, until: boolean, back = false, max = 150): Promise<string[]> {
  const names: string[] = [];
  for (let i = 0; i < max && inPane(p) !== until; i++) { await step(p, 'tab', back ? { shift: true } : undefined); names.push(named(p)); }
  return names;
}

test('Tab enters the pane at its first stop, Shift-Tab leaves it, Tab past its last stop goes on', async () => {
  const p = await open();
  await step(p, 'escape');
  expect(inPane(p)).toBe(false);
  const before = named(p);
  expect(before).not.toBe('');
  await walk(p, true);
  expect(inPane(p)).toBe(true);
  const first = named(p);
  // Back out by Shift-Tab, past the pane's own width handle: the page's last stop; Tab again: the pane's first stop.
  await step(p, 'tab', { shift: true });
  expect(named(p)).toBe('Agent width');
  await step(p, 'tab', { shift: true });
  expect(inPane(p)).toBe(false);
  expect(named(p)).not.toBe('');
  await step(p, 'tab');
  expect(inPane(p)).toBe(true);
  expect(named(p)).toBe(first);
  // Through the pane and out of its far end: the cycle goes on, something of the page scope has the focus.
  const inside = await walk(p, false);
  expect(inPane(p)).toBe(false);
  expect(inside.length).toBeGreaterThan(1);
  expect(named(p)).not.toBe('');
});

test('Shift-Tab into the pane lands on its last stop', async () => {
  const p = await open();
  await step(p, 'escape');
  // Forward once to learn the pane's stops in order.
  await walk(p, true);
  const stops = [named(p), ...(await walk(p, false))];
  const last = stops[stops.length - 2];
  // Now on the first area after the pane; Shift-Tab goes straight back in, at the pane's last stop.
  await step(p, 'tab', { shift: true });
  expect(inPane(p)).toBe(true);
  expect(named(p)).toBe(last!);
});

test('Esc after a Tab entry gives the focus back to the page control it came from', async () => {
  const p = await open();
  await step(p, 'escape');
  // The control the last Tab left from: the one the focus stood on already when the first Tab enters the pane.
  const names = [named(p), ...(await walk(p, true))];
  const from = names[names.length - 2]!;
  expect(from).not.toBe('');
  await step(p, 'escape');
  expect(inPane(p)).toBe(false);
  expect(named(p)).toBe(from);
});

test('Alt+J enters a pane that was left and closes it only from inside', async () => {
  const p = await open();
  const openFrame = p.frame;
  await step(p, 'escape');
  expect(inPane(p)).toBe(false);
  await step(p, 'j', { meta: true });
  // Still open, and entered again.
  expect(inPane(p)).toBe(true);
  expect(p.frame).toContain('Close Agent');
  expect(openFrame).toContain('Close Agent');
  await step(p, 'j', { meta: true });
  expect(inPane(p)).toBe(false);
  expect(p.frame).not.toContain('Close Agent');
});

test('closed from inside after a Tab entry: the focus is back on a page control', async () => {
  const p = await open();
  await step(p, 'escape');
  await walk(p, true);
  await step(p, 'j', { meta: true });
  expect(p.frame).not.toContain('Close Agent');
  // The page is redrawn wider without the pane, so the control it came from may be gone: some page control has it.
  expect(inPane(p)).toBe(false);
  expect(named(p)).not.toBe('');
});
