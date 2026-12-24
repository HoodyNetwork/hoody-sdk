// Drawer.term.tsx: the body scrolls on the Page keys.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Text below the last control of a body taller than the screen is reached with PageDown / End, and Home goes back | 'page keys' |
// | 2 | An open Combobox list pages itself and the body stays; with the list closed the body scrolls | 'an open Combobox list' |
// | 3 | A path field's entries page first; at the list's end the body scrolls (the list is there while the field has the focus), and from below the field PageUp scrolls back a page | 'a path field' |
//
// At 80x24 a free server's panel ends with a section of plain text ("Renewal and billing") under its last
// link. The body moved only with the focus, so that text could not be brought on screen.
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot, Text } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { Button } from '../controls/Button';
import { Combobox } from '../forms/more';
import { PathField } from '../forms/PathField';
import { Drawer } from './Drawer';

test('page keys scroll a body taller than the screen: End shows its last line, Home its first', async () => {
  const t = await drawTest(
    <FocusRoot><OverlayHost>
      <Drawer isOpen onOpenChange={() => {}} title="A server" size="sm" resizeKey="test-body-keys">
        <Text>first line</Text>
        <Button onPress={() => {}}>Only control</Button>
        {Array.from({ length: 40 }, (_, i) => <Text key={i}>{`row ${i + 1}`}</Text>)}
        <Text>last line</Text>
      </Drawer>
    </OverlayHost></FocusRoot>,
    { width: 80, height: 16 },
  );
  const open = await t.settle();
  expect(open).toContain('first line');
  expect(open).not.toContain('last line');
  t.mockInput.pressKey('\x1b[6~' as never); // PageDown: mockInput has no name for it
  const paged = await t.settle();
  expect(paged).not.toContain('first line');
  expect(paged).toContain('A server'); // the head stays
  t.mockInput.pressKey('END');
  const end = await t.settle();
  expect(end).toContain('last line');
  t.mockInput.pressKey('HOME');
  expect(await t.settle()).toContain('first line');
  t.renderer.destroy();
}, 60_000);

test('an open Combobox list takes the Page keys: the list pages and the drawer behind it stays; closed, the drawer scrolls', async () => {
  const got: string[] = [];
  const options = Array.from({ length: 14 }, (_, i) => ({ value: `c${i + 1}`, label: `Choice ${i + 1}` }));
  function Pick() {
    const [v, set] = useState<string | undefined>(undefined);
    return <Combobox label="Pick" options={options} value={v} onChange={(x) => { got.push(x); set(x); }} />;
  }
  const t = await drawTest(
    <FocusRoot><OverlayHost>
      <Drawer isOpen onOpenChange={() => {}} title="A server" size="sm" resizeKey="test-combo-keys">
        <Text>first line</Text>
        <Pick />
        {Array.from({ length: 40 }, (_, i) => <Text key={i}>{`row ${i + 1}`}</Text>)}
      </Drawer>
    </OverlayHost></FocusRoot>,
    { width: 80, height: 24 },
  );
  // The list opens with the field's focus.
  let f = await t.settle();
  for (let i = 0; i < 4 && !f.includes('Choice 2'); i++) { t.mockInput.pressTab(); f = await t.settle(); }
  expect(f).toContain('Choice 2');
  t.mockInput.pressKey('\x1b[6~' as never);
  f = await t.settle();
  expect(f).toContain('first line');
  expect(f).toContain('Choice 11');
  t.mockInput.pressEnter();
  await t.settle();
  expect(got).toEqual(['c11']); // LIST_ROWS (10) options on from the first
  t.mockInput.pressKey('\x1b[6~' as never);
  expect(await t.settle()).not.toContain('first line');
  t.renderer.destroy();
}, 60_000);

test('a path field with its entries under it: the Page keys move in the list first, and at its end the drawer scrolls', async () => {
  const entries = Array.from({ length: 12 }, (_, i) => ({ name: `folder${String(i + 1).padStart(2, '0')}`, dir: true }));
  const read = { entries, dir: '', want: () => {} };
  function Where() {
    const [v, set] = useState('');
    return <PathField label="Folder" value={v} onChange={(p) => set(p)} read={read} rootLabel="~" />;
  }
  const t = await drawTest(
    <FocusRoot><OverlayHost>
      <Drawer isOpen onOpenChange={() => {}} title="A server" size="sm" resizeKey="test-path-keys">
        <Text>first line</Text>
        <Where />
        {/* More than two pages of rows, so the second page down is not the end yet. */}
        {Array.from({ length: 90 }, (_, i) => <Text key={i}>{`row ${i + 1}`}</Text>)}
      </Drawer>
    </OverlayHost></FocusRoot>,
    { width: 80, height: 24 },
  );
  let f = await t.settle();
  for (let i = 0; i < 4 && !f.includes('folder02'); i++) { t.mockInput.pressTab(); f = await t.settle(); }
  expect(f).toContain('folder02');
  const page = async (k: string): Promise<string> => { t.mockInput.pressKey(k as never); return t.settle(); };
  f = await page('\x1b[6~');
  expect(f).toContain('▌ folder08/');
  expect(f).toContain('first line');
  f = await page('\x1b[6~');
  expect(f).toContain('▌ folder12/');
  expect(f).toContain('first line');
  f = await page('\x1b[5~');
  expect(f).toContain('▌ folder04/');
  await page('\x1b[6~');
  await page('\x1b[6~');
  // The end of the list: the drawer's now.
  const one = await page('\x1b[6~');
  expect(one).not.toContain('first line');
  // Scrolled away from the field: PageUp goes back one page, not to the field and its list.
  f = await page('\x1b[6~');
  expect(f).not.toContain('folder');
  expect(f).not.toBe(one);
  expect(await page('\x1b[5~')).toBe(one);
  t.renderer.destroy();
}, 60_000);
