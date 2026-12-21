// Menu.term.tsx: a row's label and its description line, as the menu's width leaves them.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A ticked row, the widest: its label whole beside its box | 'a ticked row keeps its label whole beside its box' |
// | 2 | A description far longer than the menu wraps, inside the frame | 'a long description wraps' |
// | 3 | Still to do: the width measured in cells, one measure for menus and pickers | it.todo |
//
// The width counts a row by string length. Measuring it in cells (a box lead, the ✓ of a chosen row, wide and joined
// characters) has to agree with every terminal's own cell width: under TERM_PROGRAM=vscode (wcwidth) a description
// holding 👩‍💻 wrapped where the string length kept it whole.
import { expect, it, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { ActionMenu } from './Menu';

const open = async (items: Parameters<typeof ActionMenu>[0]['items']) => {
  const t = await drawTest(<FocusRoot><OverlayHost><Box dir="row" justify="end"><ActionMenu label="Add" icon="plus" items={items} /></Box></OverlayHost></FocusRoot>, { width: 80, height: 24 });
  await t.settle(); t.mockInput.pressTab(); await t.settle(); t.mockInput.pressEnter();
  const f = await t.settle();
  t.renderer.destroy();
  return f;
};

test('a ticked row keeps its label whole beside its box', async () => {
  const f = await open([
    { id: 'show', label: 'Show', select: 'many', items: [
      { id: 'hidden', label: 'Hidden files and their folders', checked: true, onAction: () => {} },
      { id: 'sizes', label: 'Sizes', checked: false, onAction: () => {} },
    ] },
  ]);
  expect(f).toContain('Hidden files and their folders');
});

test('a long description wraps', async () => {
  const long = 'Add images (up to 4, 4 MB each) or text files (up to 24 KB) from this computer, one at a time or several';
  const f = await open([{ id: 'a', label: 'Attach a file', icon: 'paperclip', description: long, onAction: () => {} }]);
  const rows = f.split('\n').filter((l) => l.includes('│'));
  expect(rows.some((l) => l.includes('Add images'))).toBe(true);
  expect(rows.some((l) => l.includes('several'))).toBe(true);
  for (const l of rows) expect(l.length).toBeLessThanOrEqual(80);
});

const CW = 'STRUCTURAL-TODO "terminal cell width: one measure for menus and pickers"';
it.todo(`${CW}: a description that fits a menu a little wider stays on one line ("Attach a web page, as Markdown or as it is" never leaves "is" alone)`);
it.todo(`${CW}: the chosen row of a one-of group keeps its label whole beside its ✓`);
it.todo(`${CW}: a chosen label with combining accents ("Français (région défaut)") is not cut beside its ✓`);
it.todo(`${CW}: descriptions holding 👩‍💻 or 保存 that fit stay on one line, at 80x24 and 120x40`);
it.todo(`${CW}: under TERM_PROGRAM=vscode (wcwidth), "Open" (files icon, "👩‍💻 This is a test") and "Other" (link icon): "test" does not wrap, at 80x24 and 120x40`);
it.todo(`${CW}: with 39 more link items, emoji, combining and accented right-to-left descriptions do not newly wrap`);
