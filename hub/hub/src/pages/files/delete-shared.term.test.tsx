// Files in the terminal: deleting something inside a folder this computer shares with another computer.
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | shares state, the projects folder (shared with cedar) → README.md → Row actions → Delete | the dialog says the folder is shared and the other computer loses the files too; Delete stays off until the name is typed; nothing is sent before the press |
//
// The terminal does not draw the Shared folders section, but the delete planner reads what the computer shares all the
// same (DeletePlanner.tsx): the warning and the typed confirm do not depend on that section.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import kit from '../../kit/strings.en.json';
import { act, queryAllByRole, semanticsOf, within, type SemNode } from '../../term/prim/semantics';
import { sentChanges } from './fixtures';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const esc = (x: string): string => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fill = (x: string, v: Record<string, string | number>): string => x.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k]));
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(p: PageSession, ok: () => boolean, tries = 40): Promise<string> {
  let frame = await p.settle();
  for (let i = 0; i < tries && !ok(); i++) { await pause(250); frame = await p.settle(); }
  return frame;
}
const rowNamed = (p: PageSession, name: string): SemNode | undefined => queryAllByRole(tree(p), 'row').find((r) => r.name.split(/\s+/).includes(name));

test('Delete inside a shared folder: says it is shared, and Delete stays off until the name is typed', async () => {
  s = await renderPage({ page: 'files', fx: 'shares', cols: 120, rows: 40, path: '/files?a=atlas.00a1&ap=%2Fhome%2Fada%2Fprojects' });
  const p = s;
  await until(p, () => rowNamed(p, 'README.md') !== undefined);
  const row = rowNamed(p, 'README.md');
  expect(row).toBeDefined();
  const menu = queryAllByRole(within(row!), 'button', { name: kit['table.rowActions'] })[0];
  expect(menu).toBeDefined();
  act(menu!, 'press');
  const item = () => queryAllByRole(tree(p), 'menuitem', { name: new RegExp(`^${esc(strings['action.delete'])}`) })[0];
  await until(p, () => item() !== undefined);
  act(item()!, 'press');
  const title = fill(strings['delete.titleOne'], { name: 'README.md' });
  const confirm = () => queryAllByRole(tree(p), 'alertdialog', { name: title })[0];
  const typed = () => { const d = confirm(); return d ? queryAllByRole(within(d), 'textbox', { name: fill(strings['delete.typeToConfirm'], { text: 'README.md' }) })[0] : undefined; };
  const del = () => { const d = confirm(); return d ? queryAllByRole(within(d), 'button', { name: strings['action.delete'] })[0] : undefined; };
  // A plain file elsewhere gets a one-press confirm; here the plan asks for the name because the folder is shared.
  const frame = await until(p, () => typed() !== undefined);
  expect(typed()).toBeDefined();
  // The sentence wraps in the dialog: read the dialog's own cells, row by row, with the wrap folded back.
  const [x, y, w, hgt] = confirm()!.box;
  const said = frame.split('\n').slice(y, y + hgt).map((l) => [...l].slice(x + 1, x + w - 1).join('').trim()).join(' ').replace(/\s+/g, ' ');
  expect(said).toContain(fill(strings['delete.shared'], { name: 'atlas' }));
  expect(del()?.states.disabled).toBe(true);
  expect(sentChanges).toEqual([]);
  // Part of the name keeps Delete off; the whole name arms the button that is there.
  act(typed()!, 'type', 'README');
  await until(p, () => false, 4);
  expect(del()).toBeDefined();
  expect(del()!.states.disabled).toBe(true);
  act(typed()!, 'type', '.md');
  await until(p, () => del() !== undefined && del()!.states.disabled !== true);
  expect(del()).toBeDefined();
  expect(del()!.states.disabled).toBeUndefined();
  expect(sentChanges).toEqual([]);
  expect(p.failures).toEqual([]);
}, 240_000);
