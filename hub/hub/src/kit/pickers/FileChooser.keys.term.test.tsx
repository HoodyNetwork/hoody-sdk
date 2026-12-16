// FileChooser in the terminal, by keys only (FileChooser.term.test.tsx presses through the tree, never a key): the
// header's "↓/↑ move, Enter opens or selects, Backspace goes up". Opening a folder from the list replaces its rows, so
// the row that had the focus unmounts. Unless the focus is moved, nothing has it afterwards (focus.ts: an unmounted
// focused thing is handed to the nearest stop left in its region, here a button of the dialog's foot), and Enter then
// presses that button instead of acting in the list.
import { afterEach, expect, test } from 'bun:test';
import { useCallback, useMemo, useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, PaneSize } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { withArrival } from '../../term/prim/arrival';
import { focusedNode, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { FileChooser, type FileChooserProps } from './FileChooser';
import type { ChooserEntry, ChooserPlace, ChooserReads, ChooserResult } from './fileChooser';

const F = (name: string, size: number): ChooserEntry => ({ name, dir: false, size });
const D = (name: string): ChooserEntry => ({ name, dir: true });
const TREE: Record<string, ChooserEntry[]> = {
  '': [D('home'), F('readme.txt', 120)],
  'home/': [D('ada'), D('spare')],
  'home/spare/': [],
  'home/ada/': [F('notes.md', 1200), F('big.iso', 64 * 1024 * 1024), F('cart.ts', 900)],
};

let t: TestTerm | null = null;
let guardOff: (() => void) | null = null;
let closes = 0;
afterEach(() => { t?.renderer.destroy(); t = null; held.on = false; held.release = null; guardOff?.(); guardOff = null; });
const got: ChooserResult[][] = [];
/** While `on`, the host answers the next folder only when the test calls release() (a slow computer). */
const held: { on: boolean; release: (() => void) | null } = { on: false, release: null };

function Host(p: Partial<FileChooserProps>) {
  const [place, setPlace] = useState<ChooserPlace | null>(null);
  const want = useCallback((x: ChooserPlace | null) => {
    if (held.on && x !== null) held.release = () => setPlace(x);
    else setPlace(x);
  }, []);
  const reads = useMemo<ChooserReads>(() => {
    const entries = place ? TREE[place.dir] : undefined;
    return { folder: { place: entries ? place : null, entries: entries ?? [], failed: place !== null && !entries }, want };
  }, [place, want]);
  return <FileChooser isOpen onClose={() => { closes++; }} overlayId="test-chooser" mode="file" reads={reads} rootLabel="/" start="home/ada/" onChoose={(r) => { got.push([...r]); }} {...p} />;
}

const settle = async () => {
  await t!.settle();
  await new Promise((r) => setTimeout(r, 30));
  return t!.settle();
};
const draw = async (p: Partial<FileChooserProps> = {}) => {
  got.length = 0;
  closes = 0;
  t = await drawTest(<FocusRoot><OverlayHost><PaneSize><Host {...p} /></PaneSize></OverlayHost></FocusRoot>, { width: 100, height: 40 });
  return settle();
};
const focused = () => focusedNode(semanticsOf(t!.renderer as unknown as SemRoot));
/** Tab until a row of the list has the focus (the list is one stop); fails when none ever does. */
async function tabIntoList(): Promise<void> {
  for (let i = 0; i < 20 && focused()?.role !== 'option'; i++) { t!.mockInput.pressTab(); await settle(); }
  expect(focused()?.role).toBe('option');
}

// Catches the focus coming back (FileChooser.term.tsx lines 312-317; the flag set at 267-268 for Backspace and at 423
// for a folder row) and the row keys (line 260 ↓, lines 266-268 Backspace).
test('↓ moves; Backspace goes up and Enter opens a folder, the keyboard staying in the list; Enter twice chooses', async () => {
  await draw();
  await tabIntoList();
  expect(focused()?.name).toMatch(/^big\.iso/);
  t!.mockInput.pressArrow('down');
  await settle();
  expect(focused()?.name).toMatch(/^cart\.ts/);
  t!.mockInput.pressBackspace();
  await settle();
  expect(focused()?.role).toBe('option');
  expect(focused()?.name).toMatch(/^ada, folder/);
  t!.mockInput.pressEnter();
  await settle();
  expect(focused()?.name).toMatch(/^big\.iso/);
  t!.mockInput.pressArrow('down');
  await settle();
  t!.mockInput.pressEnter(); // selects cart.ts
  await settle();
  expect(focused()?.name).toMatch(/^cart\.ts.*selected/);
  expect(got).toHaveLength(0);
  t!.mockInput.pressEnter(); // chooses it
  await settle();
  expect(got).toEqual([[{ computer: null, realm: null, path: 'home/ada/cart.ts', fullPath: '/home/ada/cart.ts', name: 'cart.ts', kind: 'file', size: 900 }]]);
});

// A folder that takes a while to answer: its rows are gone before the new ones arrive, so the focus is handed on to a
// button of the dialog (focus.ts, a removed focus is never dropped). Nobody chose that button: when the rows arrive the
// focus goes back to the list, where the person was working.
test('a slow folder: the focus that waited on a button of the dialog comes back to the list when the rows arrive', async () => {
  await draw();
  await tabIntoList();
  held.on = true;
  t!.mockInput.pressBackspace();
  await settle();
  expect(held.release).not.toBeNull(); // the folder above is asked for and not answered yet
  expect(focused()?.role).not.toBe('option'); // the row that had the focus is gone
  held.release!();
  await settle();
  expect(focused()?.role).toBe('option');
  expect(focused()?.name).toMatch(/^ada, folder/);
});

// The guard: the focus comes back only when nobody put it where it is (nothing has it, or it was handed on from the
// removed row). A person who moved it while the folder was loading keeps it where they put it.
test('a person who Tabs away while the folder loads keeps the focus there when the rows arrive', async () => {
  await draw();
  await tabIntoList();
  held.on = true;
  t!.mockInput.pressBackspace();
  await settle();
  expect(held.release).not.toBeNull(); // the folder above is asked for and not answered yet
  const waiting = focused(); // the row that had the focus is gone: a button of the dialog holds it meanwhile
  expect(waiting?.role).not.toBe('option');
  t!.mockInput.pressTab();
  await settle();
  const put = focused();
  expect(put).not.toBeNull();
  expect(put!.role).not.toBe('option');
  expect(put!.name).not.toBe(waiting?.name); // the Tab moved it: it is the person's now
  held.release!();
  await settle();
  expect(t!.captureCharFrame()).toContain(' ada'); // the rows are drawn
  expect(focused()?.role).toBe(put!.role);
  expect(focused()?.name).toBe(put!.name);
});

// The arrival guard as a person's terminal has it (the test preload turns it off; here it is on, with the test's
// clock). The focus the chooser gives the new rows is the Hub's placement: the Enter that opened the folder, held down
// or pressed again as the rows arrive, does not press the row it landed on. Both ways the focus comes back are covered:
// to an empty dialog (the folder answered at once) and from the button that held it meanwhile (it answered late).
test.each([['at once', false], ['late', true]] as const)('a folder that answers %s: Enter repeated as its rows arrive presses nothing; after a pause it selects', async (_when, late) => {
  let now = 1000;
  guardOff = withArrival(300, () => now);
  await draw();
  await tabIntoList();
  t!.mockInput.pressBackspace();
  await settle();
  expect(focused()?.name).toMatch(/^ada, folder/);
  now += 1000; // a pause: this Enter is the person's, on the folder row
  held.on = late;
  t!.mockInput.pressEnter();
  await settle();
  if (late) {
    expect(focused()?.role).not.toBe('option');
    held.release!();
    await settle();
  }
  expect(focused()?.name).toMatch(/^big\.iso/);
  for (let i = 0; i < 3; i++) { now += 30; t!.mockInput.pressEnter(); await settle(); } // the key, still down
  expect(focused()?.name).toMatch(/^big\.iso/);
  expect(focused()?.name).not.toMatch(/selected/);
  expect(got).toHaveLength(0);
  expect(closes).toBe(0);
  now += 1000; // let go, then pressed: the person's Enter selects the file
  t!.mockInput.pressEnter();
  await settle();
  expect(focused()?.name).toMatch(/^big\.iso.*selected/);
  expect(got).toHaveLength(0);
});

// A key that moves nothing on the button that holds the focus meanwhile (↓ on Cancel) is not the person choosing that
// button: the focus never left it, so the list still takes it back, and the next Enter does not cancel the dialog.
test('a slow folder: ↓ pressed while a button of the dialog holds the focus leaves it the list\'s to take back', async () => {
  await draw();
  await tabIntoList();
  held.on = true;
  t!.mockInput.pressBackspace();
  await settle();
  const waiting = focused();
  expect(waiting?.role).toBe('button');
  t!.mockInput.pressArrow('down');
  await settle();
  expect(focused()?.name).toBe(waiting!.name); // nothing moved
  held.release!();
  await settle();
  expect(focused()?.role).toBe('option');
  expect(focused()?.name).toMatch(/^ada, folder/);
  expect(closes).toBe(0);
});

// A folder with nothing in it has no row to give the focus back to: its ".." row takes it once the empty listing is in
// (not before: while the folder is read there is nothing to say it is empty), and Backspace there goes up again.
test.each([['at once', false], ['late', true]] as const)('an empty folder that answers %s: the ".." row takes the focus, and Backspace goes back up', async (_when, late) => {
  await draw({ start: 'home/' });
  await tabIntoList();
  expect(focused()?.name).toMatch(/^ada, folder/);
  t!.mockInput.pressArrow('down');
  await settle();
  expect(focused()?.name).toMatch(/^spare, folder/);
  held.on = late;
  t!.mockInput.pressEnter();
  await settle();
  if (late) {
    expect(focused()?.name).not.toMatch(/^\.\./); // still read: a button of the dialog holds the focus
    held.on = false;
    held.release!();
    await settle();
  }
  expect(focused()?.role).toBe('button');
  expect(focused()?.name).toMatch(/^\.\., /);
  // Backspace on "..": the folder above is listed again. That folder has a ".." of its own, so the row is still there
  // and keeps the focus (Backspace again goes further up); ↓ steps into the rows.
  t!.mockInput.pressBackspace();
  await settle();
  expect(t!.captureCharFrame()).toContain(' spare');
  expect(focused()?.name).toMatch(/^\.\., /);
  t!.mockInput.pressArrow('down');
  await settle();
  expect(focused()?.role).toBe('option');
  expect(focused()?.name).toMatch(/^ada, folder/);
  expect(closes).toBe(0);
});
