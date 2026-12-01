// Files in the terminal, two panes side by side (a wide terminal).
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | 200 columns, Two panes on /srv/app and /srv | everything the left pane draws ends before the splitter: its folder bar and its table lay out for the half they have, so no button, column or row menu is cut by the other pane |
// | 2 | as 1 | each pane keeps its whole folder bar (Upload) and every row its row menu |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import kit from '../../kit/strings.en.json';
import { queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';
import upload from './Upload.strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const all = (ns: readonly SemNode[]): SemNode[] => ns.flatMap((n) => [n, ...all(n.children)]);
test('side by side: the left pane draws inside its half, with its whole bar and every row menu', async () => {
  s = await renderPage({ page: 'files', cols: 200, rows: 50, path: '/files?a=atlas.00a1&ap=%2Fsrv%2Fapp&b=atlas.00a1&bp=%2Fsrv&panes=two' });
  const p = s;
  const split = () => queryAllByRole(tree(p), 'separator', { name: strings['split.label'] })[0];
  const dataRows = () => queryAllByRole(tree(p), 'row').filter((r) => queryAllByRole(r.children, 'checkbox', { name: kit['table.selectRow'] }).length > 0);
  // /srv/app lists 3 items and /srv lists 3: both panes have answered when 6 rows are drawn.
  let frame = await p.settle();
  for (let i = 0; i < 40 && !(split() && dataRows().length >= 6); i++) { await pause(250); frame = await p.settle(); }
  expect(split()).toBeDefined();
  const [edge, top, , height] = split()!.box;
  // What the two panes draw: everything in the splitter's rows. The left pane's things start left of the splitter.
  const inPanes = all(tree(p)).filter((n) => n.box[2] > 0 && n.box[1] >= top && n.box[1] < top + height && n.role !== 'separator' && n.box[2] < 150);
  const left = inPanes.filter((n) => n.box[0] < edge);
  const right = inPanes.filter((n) => n.box[0] > edge);
  // Nothing the left pane draws reaches the splitter's column.
  expect(left.filter((n) => n.box[0] + n.box[2] > edge).map((n) => `${n.role} "${n.name}" ends at ${n.box[0] + n.box[2]}, splitter at ${edge}`)).toEqual([]);
  // Each pane's bar is whole and each of its rows has its menu.
  for (const side of [left, right]) {
    expect(side.filter((n) => n.role === 'button' && n.name === upload['action.upload']).length).toBe(1);
    const rows = side.filter((n) => n.role === 'row' && queryAllByRole(n.children, 'checkbox', { name: kit['table.selectRow'] }).length > 0);
    expect(rows.length).toBe(3);
    for (const r of rows) expect(queryAllByRole(r.children, 'button', { name: kit['table.rowActions'] }).filter((m) => m.box[2] > 0 && (side === left ? m.box[0] + m.box[2] <= edge : true)).length).toBe(1);
  }
  // On screen: the left pane's Upload is drawn whole, left of the splitter.
  // Only the cells left of the splitter count: the right pane's own Upload is on the same row.
  const leftCells = frame.split('\n').map((l) => [...l].slice(0, edge).join(''));
  expect(leftCells.filter((l) => l.includes(`[${upload['action.upload']}]`)).length).toBe(1);
  expect(p.failures).toEqual([]);
}, 240_000);
