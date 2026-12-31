// The terminal's first page of a computer has the browser's list of programs: closed it takes no line of its own, open it names
// every program that does not stand above already.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { KIT_LIST } from './parts/inside/kit/list';
import kit from './parts/inside/kit/strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (p: PageSession) => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
};

test('80x24: "All programs" stands in the lines of "Open on atlas" and opens the others there', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?sel=atlas.00a1', fx: null, cols: 80, rows: 24 });
  await s.settle();
  expect(s.frame).toContain(kit.all);
  expect(s.frame).not.toContain(kit['name.sqlite']);
  const lines = s.frame.split('\n');
  const y = lines.findIndex((l) => l.includes(kit.all));
  await s.click(lines[y]!.indexOf(kit.all) + 1, y);
  await s.settle();
  const above = ['terminal', 'screen', 'files', 'browser', 'ai'];
  for (const e of KIT_LIST) if (!above.includes(e.key)) expect(queryAllByRole(tree(s), 'button', { name: kit[`name.${e.key}` as 'name.code'] }).length, e.key).toBe(1);
}, 180_000);
