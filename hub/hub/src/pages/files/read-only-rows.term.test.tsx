// Files in the terminal: what can be picked, and why a bulk action is off.
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | tokenRead state (a session that cannot change files) | no row checkbox and no Select all: nothing can be done with a pick there |
// | 2 | a folder with a name that cannot be acted on, that row and another picked | Delete selected is off and its reason names the row in the way |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import kit from '../../kit/strings.en.json';
import { act, queryAllByRole, semanticsOf, within, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(p: PageSession, ok: () => boolean, tries = 40): Promise<string> {
  let frame = await p.settle();
  for (let i = 0; i < tries && !ok(); i++) { await pause(250); frame = await p.settle(); }
  return frame;
}
const rowNamed = (p: PageSession, name: string): SemNode | undefined => queryAllByRole(tree(p), 'row').find((r) => r.name.split(/\s+/).includes(name));
const ADA = '/files?a=atlas.00a1&ap=%2Fhome%2Fada';

test('a read-only session: rows cannot be picked', async () => {
  s = await renderPage({ page: 'files', fx: 'tokenRead', cols: 120, rows: 40, path: ADA });
  const p = s;
  await until(p, () => rowNamed(p, 'notes.txt') !== undefined);
  expect(rowNamed(p, 'notes.txt')).toBeDefined();
  expect(queryAllByRole(tree(p), 'checkbox', { name: kit['table.selectRow'] })).toEqual([]);
  expect(queryAllByRole(tree(p), 'checkbox', { name: kit['table.selectAll'] })).toEqual([]);
}, 240_000);

test('a pick holding a row that cannot be changed: the reason names that row', async () => {
  s = await renderPage({ page: 'files', cols: 120, rows: 40, path: ADA });
  const p = s;
  await until(p, () => rowNamed(p, 'notes.txt') !== undefined);
  const stuck = queryAllByRole(tree(p), 'row').find((r) => r.name.includes(strings['row.lossy']));
  expect(stuck).toBeDefined();
  for (const r of [stuck!, rowNamed(p, 'notes.txt')!]) act(queryAllByRole(within(r), 'checkbox')[0]!, 'press');
  const del = () => queryAllByRole(tree(p), 'button', { name: strings['action.deleteSelected'] })[0];
  await until(p, () => del() !== undefined);
  expect(del()?.states.disabled).toBe(true);
  // The reason leads with the row's own name (the fixture's one name with bytes that are no text, drawn "caf" + a mark).
  expect(del()?.description ?? '').toMatch(/^caf.+: /);
  expect(del()?.description ?? '').toContain(strings['name.lossy']);
}, 240_000);
