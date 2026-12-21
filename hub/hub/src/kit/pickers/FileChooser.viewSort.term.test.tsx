// FileChooser.term.tsx: the View menu's sort actions (KI-M9).
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | In a folder, the sort in use says its direction (the web head's words) | 'the sort in use says its direction' |
// | 2 | While a search's matches are shown, the sort actions are gone (they changed nothing there) | 'no sort over matches' |
//
// Search matches come in the order found (FileChooser.hooks.ts), so a sort action reorders nothing there; the web hides
// its sort heads while finding (FileChooser.tsx), and the View menu leaves its Sort by actions out the same way.
import { afterEach, expect, test } from 'bun:test';
import { useCallback, useMemo, useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, PaneSize } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { act, getAllByRole, queryAllByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { FileChooser } from './FileChooser';
import type { ChooserEntry, ChooserFindAsk, ChooserFound, ChooserPlace, ChooserReads } from './fileChooser';

const F = (name: string, size: number): ChooserEntry => ({ name, dir: false, size });
const D = (name: string): ChooserEntry => ({ name, dir: true });
const TREE: Record<string, ChooserEntry[]> = {
  '': [D('home')],
  'home/': [D('ada')],
  'home/ada/': [D('shop'), F('notes.md', 1200), F('cart.ts', 900)],
  'home/ada/shop/': [F('cart.ts', 900)],
};

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

function Host() {
  const [place, setPlace] = useState<ChooserPlace | null>(null);
  const [ask, setAsk] = useState<ChooserFindAsk | null>(null);
  const want = useCallback((x: ChooserPlace | null) => setPlace(x), []);
  const wantFind = useCallback((a: ChooserFindAsk | null) => setAsk(a), []);
  const reads = useMemo<ChooserReads>(() => {
    const entries = place ? TREE[place.dir] : undefined;
    const found: ChooserFound[] = ask ? [{ ...F('cart.ts', 900), dir_in: 'home/ada/' }, { ...F('cart.ts', 900), dir_in: 'home/ada/shop/' }] : [];
    return {
      folder: { place: entries ? place : null, entries: entries ?? [], failed: place !== null && !entries }, want,
      find: { of: ask, items: found, want: wantFind },
    };
  }, [place, ask, want, wantFind]);
  return <FileChooser isOpen onClose={() => {}} overlayId="test-chooser-sort" mode="file" reads={reads} rootLabel="/" start="home/ada/" onChoose={() => {}} />;
}

const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);
const settle = async () => { await t!.settle(); await new Promise((r) => setTimeout(r, 30)); return t!.settle(); };
const draw = async () => { t = await drawTest(<FocusRoot><OverlayHost><PaneSize><Host /></PaneSize></OverlayHost></FocusRoot>, { width: 100, height: 40 }); return settle(); };
const openView = async () => { act(getAllByRole(tree(), 'button', { name: 'View options' })[0]!, 'press'); return settle(); };
const sorts = () => queryAllByRole(tree(), 'menuitemcheckbox').filter((n) => n.name.startsWith('Sort by'));

test('the sort in use says its direction', async () => {
  await draw();
  const f = await openView();
  expect(sorts().map((n) => n.name)).toEqual(['Sort by Name', 'Sort by Size', 'Sort by Modified']);
  // The line is drawn under the item (wrapped as the menu's width leaves it) and read as its description.
  expect(f).toContain('Name, sorted up.');
  expect(sorts()[0]!.description).toContain('Name, sorted up. Press to sort down.');
});

test('no sort over matches', async () => {
  await draw();
  act(getAllByRole(tree(), 'searchbox')[0]!, 'type', 'cart');
  await settle();
  act(getAllByRole(tree(), 'button', { name: 'Find in subfolders' })[0]!, 'press');
  const found = await settle();
  expect(found).toContain('in /home/ada/shop/');
  await openView();
  expect(queryAllByRole(tree(), 'menuitemcheckbox', { name: 'Show hidden files' })).toHaveLength(1);
  expect(sorts()).toHaveLength(0);
});
