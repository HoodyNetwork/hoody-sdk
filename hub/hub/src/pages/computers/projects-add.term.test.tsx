// Projects in a terminal > "Add a computer" at a project that is not the default one: the form stands on that project, and
// still does once the whole list of projects is in (projects.addcomputer.test.tsx is the web side). The terminal draws rows for
// Cards too, the choice until one is made, so the action is in the row's menu.
import { fixtureWorld } from '@core';
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (p: PageSession): SemNode[] => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
};
const find = (p: PageSession, role: Role, name: string | RegExp): SemNode[] => queryAllByRole(tree(p), role, { name });

const within = (n: SemNode, role: Role, name: string): SemNode[] => n.children.flatMap((c) => [...(c.role === role && c.name === name ? [c] : []), ...within(c, role, name)]);
/** The one node there is, once it is drawn. */
async function one(p: PageSession, role: Role, name: string | RegExp): Promise<SemNode> {
  for (let i = 0; i < 8 && find(p, role, name).length === 0; i++) await p.settle();
  const all = find(p, role, name);
  expect(all).toHaveLength(1);
  return all[0]!;
}

test('120x40: the row menu offers it, and the form stands on the pressed project, not on the default one', async () => {
  const other = fixtureWorld.projects.find((p) => !p.is_default)!;
  const home = fixtureWorld.projects.find((p) => p.is_default)!;
  s = await renderPage({ page: 'computers', path: '/computers/projects', cols: 120, rows: 40 });
  const row = await one(s, 'row', new RegExp(other.name));
  act(within(row, 'button', 'Row actions')[0]!, 'press');
  act(await one(s, 'menuitem', new RegExp(`^${strings['proj.add']}`)), 'press');
  await one(s, 'dialog', strings['create.title']);
  await s.settle();
  const field = new RegExp(`${strings['field.project']}$`);
  const names = find(s, 'button', field).map((b) => b.name).join(' ');
  expect(names).toContain(other.name);
  expect(names).not.toContain(home.name);
}, 240_000);
