// Access in a terminal says what the browser's says: the same answer, the same rows of who can open what, the same lines for
// what else decides; and the choices stand there right away, with no button before them.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';
import strings from './parts/AccessDrawer.strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const all = (role: Role, name: string | RegExp): SemNode[] => queryAllByRole(tree(), role, { name });
const fill = (k: keyof typeof strings, vars: Record<string, string>) => Object.entries(vars).reduce((x, [n, v]) => x.replaceAll(`{{${n}}}`, v), strings[k]);
/** The screen as words: line breaks and box edges are the terminal's own. */
const words = () => s!.frame.replace(/[^\S ]|[\u2500-\u257f]/g, ' ').replace(/ +/g, ' ');

async function open(path: string, fx?: string) {
  s = await renderPage({ page: 'computers', path, cols: 200, rows: 90, ...(fx ? { fx } : {}) });
  await s.settle();
  for (let i = 0; i < 10 && !words().includes(strings['acc.who.else']) && !all('radio', new RegExp(strings['acc.private'])).length; i++) await s.settle();
  expect(s.failures).toEqual([]);
}

test('rules from outside under a project with rules: who, what, "can\'t tell" for everybody else, and the ways on', async () => {
  await open('/computers?sel=borealis.00b2&tab=permissions', 'accessProjectUnread');
  const shown = words();
  expect(shown).toContain(fill('acc.say.rules', { name: 'borealis' }));
  expect(shown).toContain(strings['acc.say.projectToo']);
  expect(shown).toContain(fill('acc.who.password', { name: 'team' }));
  expect(shown).toContain('Terminal (1), Files');
  expect(shown).toContain(strings['acc.who.cantTell']);
  expect(shown).toContain(strings['acc.now.advanced']);
  expect(all('radio', /./).length).toBe(0);
}, 240_000);

test('one of the page\'s own choices: the choices are there without a press', async () => {
  await open('/computers?sel=atlas.00a1&tab=permissions');
  expect(all('radio', new RegExp(strings['acc.private'])).length).toBe(1);
  expect(all('button', strings['acc.pick']).length).toBe(0);
}, 240_000);
