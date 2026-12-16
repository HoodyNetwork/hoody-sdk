// FileChooser in the terminal: the base its sizes read on. Decimal by default; a caller whose own limits are kept in
// 1024s says so (`limits.sizes: 'binary'`), and a file of exactly a limit then reads the limit ("24 KB", never "25 KB").
import { afterEach, expect, test } from 'bun:test';
import { useCallback, useMemo, useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, PaneSize } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { FileChooser, type FileChooserProps } from './FileChooser';
import type { ChooserEntry, ChooserPlace, ChooserReads } from './fileChooser';

const ENTRIES: ChooserEntry[] = [
  { name: 'limit.txt', dir: false, size: 24 * 1024 },
  { name: 'photo.png', dir: false, size: 4 * 1024 * 1024 },
];

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

function Host(p: Partial<FileChooserProps>) {
  const [place, setPlace] = useState<ChooserPlace | null>(null);
  const want = useCallback((x: ChooserPlace | null) => setPlace(x), []);
  const reads = useMemo<ChooserReads>(() => ({ folder: { place, entries: place ? ENTRIES : [], failed: false }, want }), [place, want]);
  return <FileChooser isOpen onClose={() => undefined} overlayId="test-chooser-sizes" mode="files" reads={reads} rootLabel="/" start="home/ada/" onChoose={() => undefined} {...p} />;
}

const draw = async (p: Partial<FileChooserProps>) => {
  t = await drawTest(<FocusRoot><OverlayHost><PaneSize><Host {...p} /></PaneSize></OverlayHost></FocusRoot>, { width: 100, height: 40 });
  await t.settle();
  await new Promise((r) => setTimeout(r, 30));
  return t.settle();
};
const lineOf = (frame: string, name: string) => frame.split('\n').find((l) => l.includes(name)) ?? '';

test('by default a file reads in decimal units', async () => {
  const f = await draw({ limits: { maxFiles: 3, note: 'Text files up to 24 KB.' } });
  expect(lineOf(f, 'limit.txt')).toContain('25 KB');
  expect(lineOf(f, 'photo.png')).toContain('4.2 MB');
});

test('a caller whose limits are kept in 1024s has every size on that base', async () => {
  const f = await draw({ limits: { maxFiles: 3, sizes: 'binary', note: 'Text files up to 24 KB, images up to 4 MB.' } });
  expect(lineOf(f, 'limit.txt')).toContain('24 KB');
  expect(lineOf(f, 'limit.txt')).not.toContain('25 KB');
  expect(lineOf(f, 'photo.png')).toContain('4 MB');
  expect(lineOf(f, 'photo.png')).not.toContain('4.2 MB');
});
