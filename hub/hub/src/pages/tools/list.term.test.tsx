// All tools in a terminal: every tool of the web's page as one line, its places and actions behind its menu, and the same search.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, getByRef, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const open = async (cols: number, rows: number, path = '/tools') => {
  s = await renderPage({ page: 'tools', path, cols, rows });
  await s.settle();
  return s;
};
const tree = (): SemNode[] => { const { root, stdin } = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root, stdin }); };
const flat = (ns: readonly SemNode[]): SemNode[] => ns.flatMap((n) => [n, ...flat(n.children)]);
const press = async (role: string, name: string): Promise<void> => {
  const at = flat(tree()).find((n) => n.role === role && n.name === name);
  expect(at, `${role} ${name}\n${s!.frame}`).toBeDefined();
  act(getByRef(tree(), at!.ref), 'press');
  await s!.settle();
};

for (const cols of [80, 120] as const) {
  test(`${cols} columns: a tool is one line, and what it is for starts in one column`, async () => {
    const { frame, failures } = await open(cols, 90);
    const at = (['line.files', 'line.notes', 'line.computers', 'line.logs'] as const).map((key) => {
      const row = frame.split('\n').find((l) => l.includes(strings[key]));
      expect(row, `${key}\n${frame}`).toBeDefined();
      return row!.indexOf(strings[key]);
    });
    expect(new Set(at).size).toBe(1);
    // The page is drawn here now, so it no longer sends anybody to the web.
    expect(frame).not.toContain('https://');
    expect(failures).toEqual([]);
  }, 240_000);
}

test('a place in a tool\'s menu opens there', async () => {
  const page = await open(120, 90);
  await press('button', strings.more.replace('{{name}}', 'Files'));
  await press('menuitem', strings['place.transfers']);
  expect(page.frame).not.toContain(strings.search);
  expect(flat(tree()).some((n) => n.role === 'tab' && n.name.startsWith(strings['place.transfers'])), page.frame).toBe(true);
  expect(page.failures).toEqual([]);
}, 240_000);

test('the search finds actions, and says so when nothing has these words', async () => {
  const page = await open(80, 24, '/tools?q=rent');
  expect(page.frame).toContain(strings['place.rent']);
  s?.close();
  expect((await open(80, 24, '/tools?q=zzqqzz')).frame).toContain(strings.none);
}, 240_000);
