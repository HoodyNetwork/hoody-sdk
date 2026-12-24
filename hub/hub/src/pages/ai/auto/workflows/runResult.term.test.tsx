// In the terminal: a workflow's page has Run as a button of its own, and a run's page shows what the run left and what a step wrote,
// opened from its row (120x40, fixtures).
import { afterEach, expect, test } from 'bun:test';
// The terminal page-driving helpers.
import { renderPage, type PageSession } from '../../../../../scripts/term/render';
import { focusedNode, semanticsOf } from '../../../../../src/term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
async function open(path: string): Promise<PageSession> {
  s = await renderPage({ page: 'ai', cols: 120, rows: 40, path });
  await s.settle();
  return s;
}
const focused = (p: PageSession): string => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return focusedNode(semanticsOf({ root: r.root, stdin: r.stdin }))?.name ?? '';
};
async function tabTo(p: PageSession, name: RegExp): Promise<void> {
  for (let i = 0; i < 160 && !name.test(focused(p)); i++) await p.keys.press('tab');
  expect(focused(p)).toMatch(name);
}
function clean(p: PageSession): void {
  expect(p.trapsAt).toEqual([]);
  expect(p.failures).toEqual([]);
}

test("a workflow's page: Run is a button, and it opens the run form", async () => {
  const p = await open('/ai/auto/workflows?sel=release');
  await tabTo(p, /^Run$/);
  await p.keys.press('enter');
  expect(await p.settle()).toContain('Start run');
  clean(p);
}, 240_000);

test("a finished run's page: its output, and a step's output under its row", async () => {
  const p = await open('/ai/auto/workflows?view=runs&runsel=run-review');
  const frame = await p.settle();
  expect(frame).toContain('Output');
  expect(frame).toContain('The change is ready: 4 files read, 12 tests passed.');
  expect(frame).toContain('verdict');
  expect(frame).not.toContain('12 passed');
  // The arrow to the right opens the row the focus is on: the steps' first one, then the one after it.
  await tabTo(p, /\bplan\b/);
  for (let i = 0; i < 8 && !(await p.settle()).includes('12 passed'); i++) {
    if (i > 0) await p.keys.press('down');
    await p.keys.press('right');
  }
  expect(await p.settle()).toContain('12 passed');
  clean(p);
}, 240_000);
