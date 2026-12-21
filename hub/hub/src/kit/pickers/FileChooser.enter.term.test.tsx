// FileChooser in the terminal: Enter in the box acts on what was typed (the box's onSubmit, FileChooser.hooks.ts
// submitBox), as on the web, where the field's own Enter runs before the dialog's. The terminal Dialog reads keys before
// its fields and takes Enter in a one-line field for its primary unless told otherwise (fieldEnter="field"): taken
// there, a typed file name + Enter selects nothing, and in a folder chooser a typed path + Enter chooses the folder
// the box lists instead of opening the one typed. Then what submitBox does with Enter: a folder typed whole opens
// itself (never its only entry), and a hidden file typed by its full path stays listed and selected.
import { afterEach, expect, test } from 'bun:test';
import { useCallback, useMemo, useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, PaneSize } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { act, focusedNode, getByRole, queryAllByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { FileChooser } from './FileChooser';
import type { ChooserEntry, ChooserPlace, ChooserReads, ChooserResult } from './fileChooser';

const F = (name: string, size: number): ChooserEntry => ({ name, dir: false, size });
const D = (name: string): ChooserEntry => ({ name, dir: true });
const TREE: Record<string, ChooserEntry[]> = {
  '': [D('home'), D('solo'), F('readme.txt', 120)],
  'home/': [D('ada'), D('bob')],
  'home/ada/': [F('notes.md', 1200), F('big.iso', 64 * 1024 * 1024), F('cart.ts', 900), F('.profile', 30)],
  // A folder with one entry: typed whole, it is the folder opened, never that entry.
  'solo/': [D('inner')],
  'solo/inner/': [F('deep.txt', 10)],
};

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const got: ChooserResult[][] = [];

function Host({ mode }: { mode: 'file' | 'folder' }) {
  const [place, setPlace] = useState<ChooserPlace | null>(null);
  const want = useCallback((x: ChooserPlace | null) => setPlace(x), []);
  const reads = useMemo<ChooserReads>(() => {
    const entries = place ? TREE[place.dir] : undefined;
    return { folder: { place: entries ? place : null, entries: entries ?? [], failed: place !== null && !entries }, want };
  }, [place, want]);
  return <FileChooser isOpen onClose={() => undefined} overlayId="test-chooser" mode={mode} reads={reads} rootLabel="/" start="home/ada/" onChoose={(r) => { got.push([...r]); }} />;
}

const settle = async () => {
  await t!.settle();
  await new Promise((r) => setTimeout(r, 30));
  return t!.settle();
};
const draw = async (mode: 'file' | 'folder') => {
  got.length = 0;
  t = await drawTest(<FocusRoot><OverlayHost><PaneSize><Host mode={mode} /></PaneSize></OverlayHost></FocusRoot>, { width: 100, height: 40 });
  return settle();
};
const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);
const focused = () => focusedNode(tree());
const box = () => getByRole(tree(), 'searchbox');
const typeInBox = async (text: string) => {
  act(box(), 'focus');
  await settle();
  await t!.mockInput.typeText(text);
  await settle();
  expect(focused()?.role).toBe('searchbox');
  expect(box().value).toBe(text);
};

// Catches the Dialog.term Enter capture (Dialog.term.tsx onKeyFirst, opted out with fieldEnter="field" by
// FileChooser.term.tsx): with the capture, Enter never reaches submitBox and the file stays unselected.
test('a file name typed in the box + Enter selects that file, and chooses nothing', async () => {
  await draw('file');
  await typeInBox('cart.ts');
  t!.mockInput.pressEnter();
  await settle();
  const rows = queryAllByRole(tree(), 'option');
  expect(rows.some((r) => /^cart\.ts.*selected/.test(r.name ?? ''))).toBe(true);
  expect(got).toHaveLength(0);
});

// With the capture, Enter presses the primary ("Use this folder") and chooses the folder the box lists while the path is
// typed (home/), instead of opening it.
const opensHome = async (typed: string) => {
  await draw('folder');
  await typeInBox(typed);
  t!.mockInput.pressEnter();
  await settle();
  expect(got).toHaveLength(0);
  // The folder typed is the one open now: the box is empty again and still lists home's folders.
  expect(box().value).toBe('');
  const rows = queryAllByRole(tree(), 'option').map((r) => r.name ?? '');
  expect(rows.some((n) => /^ada/.test(n))).toBe(true);
  expect(rows.some((n) => /^bob/.test(n))).toBe(true);
  expect(rows.some((n) => /^cart\.ts/.test(n))).toBe(false);
};
test('in a folder chooser, a path typed in the box + Enter opens that folder, and chooses nothing', async () => {
  await opensHome('/home/');
});
// Without the closing "/", the box lists the top folder filtered to "home": the capture would choose the top folder.
test('in a folder chooser, a path typed without its closing "/" + Enter opens that folder, and chooses nothing', async () => {
  await opensHome('/home');
});

// submitBox's one-match rule (one row left: open or select it) must not beat a folder typed whole: Enter would open
// the folder's only entry once its list has arrived, and the folder itself while it has not.
test('a folder typed whole + Enter opens that folder, never its only entry', async () => {
  await draw('folder');
  await typeInBox('/solo/');
  expect(queryAllByRole(tree(), 'option').map((r) => r.name ?? '').some((n) => /^inner/.test(n))).toBe(true);
  t!.mockInput.pressEnter();
  await settle();
  expect(got).toHaveLength(0);
  expect(box().value).toBe('');
  const rows = queryAllByRole(tree(), 'option').map((r) => r.name ?? '');
  expect(rows.some((n) => /^inner/.test(n))).toBe(true);
  expect(rows.some((n) => /^deep\.txt/.test(n))).toBe(false);
});

// With hidden files off, a dot file is listed only while the box names it: Enter on its full path opens its folder with
// it selected, so the box keeps its name and it stays listed, selected and choosable.
test('a hidden file typed by its full path + Enter stays listed and selected, and Choose is on', async () => {
  await draw('file');
  await typeInBox('/home/ada/.profile');
  t!.mockInput.pressEnter();
  await settle();
  expect(got).toHaveLength(0);
  const rows = queryAllByRole(tree(), 'option');
  expect(rows.some((r) => /^\.profile.*selected/.test(r.name ?? ''))).toBe(true);
  expect(getByRole(tree(), 'button', { name: 'Choose' }).states.disabled).not.toBe(true);
});
