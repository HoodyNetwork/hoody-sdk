// Files in the terminal: the Icons view. The terminal draws it as rows, not tiles, so a row keeps the list's name
// cell.
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | a folder with odd names → View options → Icons | Icons is the pane's choice now, and the rows still carry their notes ("Can't act on this", "Can't open here yet"): a tile's tooltip is not there to hold them |
// | 2 | Icons on a folder holding a name of 44 characters | the name is drawn whole, never cut in the middle as a tile's is |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { localSetting } from '../../core/prefs';
import kit from '../../kit/strings.en.json';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
// The left pane's remembered List / Icons choice (Presentation.pure.ts); read once the page has booted.
const shown = () => localSetting('hub.v3.table.present.files-a');
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(p: PageSession, ok: (frame: string) => boolean, tries = 40): Promise<string> {
  let frame = await p.settle();
  for (let i = 0; i < tries && !ok(frame); i++) { await pause(250); frame = await p.settle(); }
  return frame;
}
const rowNamed = (p: PageSession, name: string): SemNode | undefined => queryAllByRole(tree(p), 'row').find((r) => r.name.split(/\s+/).includes(name));

const all = (ns: readonly SemNode[]): SemNode[] => ns.flatMap((n) => [n, ...all(n.children)]);
/** View options, then the Icons line of its "View as" choice (the menu draws its lines as words: pressed where drawn). */
async function showIcons(p: PageSession): Promise<void> {
  const menu = queryAllByRole(tree(p), 'button', { name: kit['table.view'] })[0];
  expect(menu).toBeDefined();
  act(menu!, 'press');
  const line = () => all(tree(p)).find((n) => n.role === 'text' && n.name === strings['show.icons']);
  await until(p, () => line() !== undefined);
  expect(line()).toBeDefined();
  const [x, y] = line()!.box;
  await p.click(x + 1, y);
  await until(p, () => shown().get() === 'icons');
}

test('Icons view: rows keep their notes', async () => {
  s = await renderPage({ page: 'files', cols: 120, rows: 40, path: '/files?a=atlas.00a1&ap=%2Fhome%2Fada', afterBoot: () => { void shown().set('list'); } });
  const p = s;
  await until(p, () => rowNamed(p, 'projects') !== undefined);
  expect(shown().get()).not.toBe('icons');
  await showIcons(p);
  // The press took: Icons is what the pane shows now.
  expect(shown().get()).toBe('icons');
  await p.keys.press('escape');
  const frame = await until(p, (f) => f.includes('tab\\x09dir') && !f.includes(kit['table.present']));
  expect(frame).toContain(strings['row.lossy']);
  expect(frame).toContain(strings['row.closed']);
  expect(p.failures).toEqual([]);
}, 240_000);

const LONG = 'a-file-with-a-rather-long-name-for-icons.txt';
test('Icons view: a long name is drawn whole', async () => {
  s = await renderPage({ page: 'files', cols: 120, rows: 40, path: '/files?a=atlas.00a1&ap=%2Fusr%2Fshare', afterBoot: () => { void shown().set('icons'); } });
  const p = s;
  const frame = await until(p, (f) => f.includes(LONG.slice(0, 12)));
  expect(shown().get()).toBe('icons');
  expect(frame).toContain(LONG);
  expect(frame.split('\n').some((l) => l.includes(LONG.slice(0, 12)) && l.includes('\u2026'))).toBe(false);
  expect(p.failures).toEqual([]);
}, 240_000);
