// ItemList in the terminal (ItemList.term.tsx). ItemList.scenario.ts holds opening a row through its title, an inline
// action's press, the status words, the meta and a link row. These hold the drawing and the keyboard a person meets:
//   - order marks take the cells of the widest one and a gap, so the titles of "1" and "10" start in one column
//   - the meta line starts in its title's column, its parts apart with " · "; the details' facts under that
//   - a long title is cut with "…" while the row's actions stay whole at the line end
//   - Tab: an opening title, its inline action, then ⋯; a plain title is no stop; ⋯ opens the row's menu
//   - an inline action with a reason is still a stop, says why while focused and runs nothing
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../../term/prim/testing';
import { FocusRoot } from '../../../term/prim';
import { OverlayHost } from '../../../term/prim/Overlay';
import { ItemList } from './ItemList';
import type { ItemProps } from './types';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const draw = async (items: readonly ItemProps[], width = 70, height = 16): Promise<string> => {
  t = await drawTest(<FocusRoot><OverlayHost><ItemList label="Steps" items={items} /></OverlayHost></FocusRoot>, { width, height });
  return t.settle();
};
const step = async (fn: () => void): Promise<string> => { fn(); return t!.settle(); };
const lines = (f: string) => f.split('\n');
const rowOf = (f: string, s: string): number => lines(f).findIndex((l) => l.includes(s));

// Catches the marks' shared column (the gutter), the meta line under the title with its " · " join and the facts
// under the row.
test('marks line the titles up; the meta sits under its title with " · "; the facts under the row', async () => {
  const f = await draw([
    { id: 'a', title: 'Build the image', mark: '1', meta: ['2 min', 'yesterday'] },
    { id: 'b', title: 'Deploy', mark: '10', details: [{ label: 'Since', value: 'Monday' }] },
  ]);
  const build = rowOf(f, 'Build the image');
  const deploy = rowOf(f, 'Deploy');
  expect(lines(f)[build]).toContain(' 1 Build the image');
  expect(lines(f)[deploy]).toContain('10 Deploy');
  expect(lines(f)[build]!.indexOf('Build')).toBe(lines(f)[deploy]!.indexOf('Deploy'));
  expect(rowOf(f, '2 min · yesterday')).toBe(build + 1);
  // The list starts at column 0: the two cells of the widest mark, a gap, then the title, and the meta right under it.
  expect(lines(f)[build]!.indexOf('Build')).toBe(3);
  expect(lines(f)[build + 1]!.indexOf('2 min')).toBe(3);
  const since = rowOf(f, 'Since');
  expect(since).toBeGreaterThan(deploy);
  expect(lines(f)[since]).toContain('Monday');
});

test('the status sits beside the title; with statusBelow on its own line, between the title and the meta', async () => {
  const status = { tone: 'neutral', label: 'Idle' } as const;
  const f = await draw([
    { id: 'a', title: 'Beside', status, meta: ['report a'] },
    { id: 'b', title: 'Below', status, statusBelow: true, meta: ['report b'] },
  ]);
  expect(lines(f)[rowOf(f, 'Beside')]).toContain('Idle');
  const below = rowOf(f, 'Below');
  expect(lines(f)[below]).not.toContain('Idle');
  expect(lines(f)[below + 1]).toContain('Idle');
  expect(rowOf(f, 'report b')).toBe(below + 2);
});

// The meta is often a sentence, and what it ends on is what the person needs: a certificate's row lost "after Dec 24,
// 2026" at 80 columns, with no button on the row and nothing that opened the rest. It wraps, as on the web.
test('a meta line too long for its row wraps, two cells in, and loses no word', async () => {
  const why = 'The last check was too soon after the one before. You can check again after Dec 24, 2026.';
  // The indent is the title's column: a one-cell mark and its gap make it two cells, a list with no mark has none.
  for (const [mark, inset] of [[{ mark: '1' }, 2], [{}, 0]] as const) {
    t?.renderer.destroy();
    const f = await draw([{ id: 'a', title: 'Certificate', ...mark, meta: [why, 'shop.example.com'] }, { id: 'b', title: 'Deploy' }], 40);
    const title = rowOf(f, 'Certificate');
    expect(lines(f)[title]!.indexOf('Certificate')).toBe(inset);
    const rows = lines(f).slice(title + 1, rowOf(f, 'Deploy'));
    expect(rows.length).toBeGreaterThan(2);
    expect(rows.map((l) => l.trim()).join(' ')).toBe(`${why} · shop.example.com`);
    for (const l of rows) expect(l.search(/\S/)).toBe(inset);
    expect(f).not.toContain('…');
  }
});

// Catches the title's truncate (lines 25, 29) and the actions' shrink={0} (line 48): squeezed, the title gives way.
test('a long title is cut with "…"; its inline action and ⋯ stay whole on the same line', async () => {
  const f = await draw([{
    id: 'a', title: 'Build the image for every architecture this project ships to', onOpen: () => {},
    actions: { inline: [{ id: 'rerun', label: 'Run again', onPress: () => {} }], menu: [{ id: 'logs', label: 'Logs', onAction: () => {} }] },
  }], 44, 8);
  const top = lines(f)[rowOf(f, 'Build the')]!;
  expect(top).toContain('…');
  expect(top).not.toContain('ships to');
  expect(top).toContain('[Run again]');
  expect(top).toContain('[⋯]');
});

// Catches the opening title as a stop (lines 22-27), the plain title as none (line 29), the inline actions and the
// menu (lines 49-50) and an action with a reason drawn as a ReasonButton (ActionBar.term.tsx ActionControl).
test('Tab: the opening title, its action, ⋯, then the next row\'s reasoned action (its plain title is no stop); ⋯ opens the menu', async () => {
  const log: string[] = [];
  let f = await draw([
    { id: 'a', title: 'Build the image', onOpen: () => log.push('open'),
      actions: { inline: [{ id: 'rerun', label: 'Run again', onPress: () => log.push('rerun') }], menu: [{ id: 'logs', label: 'Logs', onAction: () => log.push('logs') }] } },
    { id: 'b', title: 'Deploy', actions: { inline: [{ id: 'go', label: 'Deploy now', disabledReason: 'Stop the computer first', onPress: () => log.push('go') }] } },
  ]);
  expect(f).not.toContain('Stop the computer first');
  await step(() => t!.mockInput.pressTab());
  await step(() => t!.mockInput.pressEnter());
  expect(log).toEqual(['open']);
  await step(() => t!.mockInput.pressTab());
  await step(() => t!.mockInput.pressEnter());
  expect(log).toEqual(['open', 'rerun']);
  f = await step(() => t!.mockInput.pressTab()); // ⋯
  expect(f).not.toContain('Logs');
  f = await step(() => t!.mockInput.pressTab()); // past the plain title "Deploy", onto Deploy now
  expect(f).toContain('Stop the computer first');
  await step(() => t!.mockInput.pressEnter());
  expect(log).toEqual(['open', 'rerun']);
  f = await step(() => t!.mockInput.pressTab({ shift: true })); // back on ⋯
  expect(f).not.toContain('Stop the computer first');
  f = await step(() => t!.mockInput.pressEnter());
  expect(f).toContain('Logs');
  await step(() => t!.mockInput.pressEnter());
  expect(log).toEqual(['open', 'rerun', 'logs']);
});
