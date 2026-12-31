// Terminal: a Bot opened from the list with Enter has the keyboard in its message box, so what is typed on goes into it. While an
// approval waits the card has it, and typed words decide nothing. The web's twin: opening.focus.page.test.tsx.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const inBox = (): boolean => { const n = focusedNode(tree()); return n?.role === 'textbox' && n.name === 'Message the Bot'; };

/** The list, then its Chief row opened with Enter, and the opening's own delay (80 ms) let pass. */
async function openChief(fx: string, cols: number, rows: number): Promise<void> {
  s = await renderPage({ page: 'bots', fx, path: '/bots', cols, rows });
  await s.settle();
  // The list has the keyboard from the start, and its rows are gone through with the arrows; Tab leaves it.
  for (let i = 0; i < 30 && !/chief/i.test(focusedNode(tree())?.name ?? ''); i++) { await s.keys.press('down'); await s.settle(); }
  expect(focusedNode(tree())?.name).toMatch(/chief/i);
  await s.keys.press('enter');
  await s.settle();
  await new Promise((r) => setTimeout(r, 300));
  await s.settle();
  expect(queryAllByRole(tree(), 'textbox', { name: 'Message the Bot' })).toHaveLength(1);
}

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`the keyboard starts in the message box, and Tab leaves it for good, ${cols}x${rows}`, async () => {
    await openChief('quietNoTasks', cols, rows);
    expect(inBox()).toBe(true);
    await s!.keys.type('hello');
    expect(s!.frame).toContain('hello');
    await s!.keys.press('tab');
    await new Promise((r) => setTimeout(r, 300));
    await s!.settle();
    expect(inBox()).toBe(false);
  }, 240_000);
}

test.each([
  ['the Bot', 'waitingApprove'],
  // Its card is drawn once the task's conversation has opened, or cannot be: later than the Bot.
  ['a task of the Bot', 'idle'],
] as const)('while %s waits for an approval the card has the keyboard, no answer of it, and typed words decide nothing', async (_who, fx) => {
  await openChief(fx, 120, 40);
  expect(inBox()).toBe(false);
  expect(focusedNode(tree())?.role).toBe('region');
  const allow = (): number => queryAllByRole(tree(), 'button').filter((b) => /^Allow once/.test(b.name)).length;
  const before = allow();
  expect(before).toBeGreaterThan(0);
  await s!.keys.type('yes');
  await s!.settle();
  expect(allow()).toBe(before);
}, 240_000);
