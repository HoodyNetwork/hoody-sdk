// Computers Overview "Open on <computer>" in a terminal: each program is a link with the outside mark and a "⋯" menu for
// its address. The three address actions (Copy address, QR code, Put on Board) stood on the page as words and took a line
// a program; they are in the menu now, so the menu is the one place they can go missing from. Every step here is a key.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { layoutFaults } from '../../term/prim/layoutcheck';
import { focusedNode, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const PROGRAMS = ['Terminal', 'Desktop', 'Files', 'Browser'];
const tree = (p: PageSession): SemNode[] => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
};
const focused = (p: PageSession): string => { const n = focusedNode(tree(p)); return n ? `${n.role} ${n.name}` : ''; };
/** The buttons of the "Open on" list with exactly this name (the sidebar has a Files of its own). */
const inList = (p: PageSession, name: string, of = 'atlas'): SemNode[] => queryAllByRole(queryAllByRole(tree(p), 'list', { name: `Open on ${of}` }), 'button', { name });
async function open(cols: number, rows: number): Promise<PageSession> {
  const p = await renderPage({ page: 'computers', path: '/computers?sel=atlas.00a1', cols, rows });
  await p.settle();
  return p;
}
/** Tab until `want` has the focus; the test fails on the name reached when it never does. */
async function tabTo(p: PageSession, want: string): Promise<void> {
  for (let i = 0; i < 90 && focused(p) !== want; i++) await p.keys.press('tab');
  expect(focused(p)).toBe(want);
}

for (const [cols, rows] of [[80, 24], [120, 40], [240, 67]] as const) {
  test(`${cols}x${rows}: the four programs are links on one line, each with its own menu, none cut`, async () => {
    s = await open(cols, rows);
    const line = s.frame.split('\n').find((l) => l.includes('Terminal ⇗')) ?? '';
    expect(line).toMatch(/Terminal ⇗ \[⋯\] {3}Desktop ⇗ \[⋯\] {3}Files ⇗ \[⋯\] {3}Browser ⇗ \[⋯\]/);
    for (const name of PROGRAMS) {
      expect(inList(s, name), name).toHaveLength(1);
      expect(inList(s, `${name} address`), name).toHaveLength(1);
    }
    // The section's engine id is in the path of every fault under it.
    const faults = layoutFaults((s.renderer as never as { root: never }).root, { cols, rows }).map((f) => `${f.kind} ${f.path}`).filter((f) => /\buses\b/.test(f));
    expect(faults).toEqual([]);
    expect(s.failures).toEqual([]);
    // The QR item waits for its opener on the first draw: disabled, and it says why (else the kit logs an error).
    expect(s.errors.filter((e) => e.includes('ActionMenu'))).toEqual([]);
  }, 180_000);
}

test('80x24: every program\'s menu is reached with Tab and holds Copy address, QR code and Put on Board', async () => {
  s = await open(80, 24);
  for (const name of PROGRAMS) {
    await tabTo(s, `button ${name} address`);
    await s.keys.press('enter');
    expect(queryAllByRole(tree(s), 'menuitem').map((n) => n.name), name).toEqual(['Copy address', 'QR code…', 'Put on Board']);
    // The first item has the focus and the arrows move through all three.
    expect(focused(s)).toBe('menuitem Copy address');
    await s.keys.press('down');
    expect(focused(s)).toBe('menuitem QR code…');
    await s.keys.press('down');
    expect(focused(s)).toBe('menuitem Put on Board');
    await s.keys.press('tab'); // closes the menu; the focus is on its button again
    expect(focused(s)).toBe(`button ${name} address`);
  }
  expect(s.failures).toEqual([]);
}, 240_000);

test('QR code opens the program\'s own dialog, and closing it brings the focus back to the menu button', async () => {
  s = await open(80, 24);
  // Its button is not drawn beside the menu and is no stop of its own.
  expect(s.frame).not.toContain('[QR]');
  expect(queryAllByRole(tree(s), 'button', { name: 'QR code' })).toHaveLength(0);
  await tabTo(s, 'button Terminal address');
  await s.keys.press('enter');
  await s.keys.press('down');
  await s.keys.press('enter');
  expect(await s.settle()).toContain('QR code: Terminal');
  await s.keys.press('escape');
  await new Promise((r) => setTimeout(r, 120)); // a lone Esc is told from the start of a key sequence by waiting
  expect(await s.settle()).not.toContain('QR code: Terminal');
  expect(focused(s)).toBe('button Terminal address');
  expect(s.failures).toEqual([]);
}, 240_000);

test('Put on Board leaves for the Board with the program to add', async () => {
  s = await open(120, 40);
  await tabTo(s, 'button Files address');
  await s.keys.press('enter');
  await s.keys.press('end');
  expect(focused(s)).toBe('menuitem Put on Board');
  await s.keys.press('enter');
  let frame = await s.settle();
  // The Board is loaded on first use, a few turns after the press.
  for (let i = 0; i < 30 && frame.includes('Open on atlas'); i++) { await new Promise((r) => setTimeout(r, 100)); frame = await s.settle(); }
  expect(frame).not.toContain('Open on atlas');
  expect(frame).toContain('Board');
  expect(s.failures).toEqual([]);
}, 240_000);

test('a stopped computer has no address to act on: Start on each program, no menu', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?sel=cedar.00c3', cols: 80, rows: 24 });
  await s.settle();
  for (const name of PROGRAMS) {
    expect(inList(s, `${name}: Start`, 'cedar'), name).toHaveLength(1);
    expect(inList(s, `${name} address`, 'cedar'), name).toHaveLength(0);
  }
}, 180_000);
