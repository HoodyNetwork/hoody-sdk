// Files in the terminal: what its Storage tab has because the terminal has no page of one storage (reach/more.term.tsx).
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | Row menu, Change password… | the window asks for it, what is typed is never drawn, saving closes it and says so |
// | 2 | A storage open as a folder | Change password… is off; Settings… opens the settings the program gave, Save off until one changes |
// | 3 | Records that can't be read | listed with what is wrong; Delete stays off until the record's name is typed, then it is gone |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, within, type SemNode } from '../../term/prim/semantics';
import folder from './places/folderSettings.strings.en.json';
import key from './places/key.strings.en.json';
import lost from './places/unreadable.strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const SECRET = 'sample-secret-value';
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(p: PageSession, ok: () => boolean, tries = 40): Promise<string> {
  let frame = await p.settle();
  for (let i = 0; i < tries && !ok(); i++) { await pause(250); frame = await p.settle(); }
  return frame;
}
const open = (fx: string) => renderPage({ page: 'files', fx, cols: 120, rows: 60, path: '/files?a=atlas.00a1&tab=storage' });
const item = (p: PageSession, name: string) => queryAllByRole(tree(p), 'menuitem', { name })[0];
const windowOf = (p: PageSession, role: 'dialog' | 'alertdialog', name: RegExp) => queryAllByRole(tree(p), role, { name })[0];
/** Opens the menu of the first storage in the list. */
async function menu(p: PageSession, want: string): Promise<void> {
  const more = () => queryAllByRole(tree(p), 'button', { name: 'Row actions' })[0];
  await until(p, () => more() !== undefined);
  expect(more()).toBeDefined();
  act(more()!, 'press');
  await until(p, () => item(p, want) !== undefined);
  expect(item(p, want)).toBeDefined();
}

test('Change password…: asks for the new one, never draws it, and says that it is saved', async () => {
  s = await open('megaClosed');
  const p = s;
  await menu(p, key['menu.password']);
  act(item(p, key['menu.password'])!, 'press');
  const box = () => { const d = windowOf(p, 'dialog', /^New password for/); return d ? queryAllByRole(within(d), 'textbox', { name: /^Password/ })[0] : undefined; };
  await until(p, () => box() !== undefined);
  act(box()!, 'type', SECRET);
  expect(await p.settle()).not.toContain(SECRET);
  act(queryAllByRole(within(windowOf(p, 'dialog', /^New password for/)!), 'button', { name: key.save })[0]!, 'press');
  const frame = await until(p, () => windowOf(p, 'dialog', /^New password for/) === undefined);
  expect(windowOf(p, 'dialog', /^New password for/)).toBeUndefined();
  expect(frame).toContain('the new sign-in details are saved');
  expect(p.failures).toEqual([]);
}, 240_000);

test('Settings…: opens what the program gave; Change password… is off while the folder is open', async () => {
  s = await open('megaOpen');
  const p = s;
  await menu(p, folder.menu);
  expect(item(p, key['menu.password'])?.states.disabled).toBe(true);
  act(item(p, folder.menu)!, 'press');
  const box = () => { const d = windowOf(p, 'dialog', /^Settings of/); return d ? queryAllByRole(within(d), 'checkbox', { name: new RegExp(`^${folder.read_only}`) })[0] : undefined; };
  await until(p, () => box() !== undefined);
  expect(box()).toBeDefined();
  const save = () => queryAllByRole(within(windowOf(p, 'dialog', /^Settings of/)!), 'button', { name: folder.save })[0];
  expect(save()?.states.disabled).toBe(true);
  act(box()!, 'press');
  await until(p, () => save()?.states.disabled !== true);
  act(save()!, 'press');
  const frame = await until(p, () => windowOf(p, 'dialog', /^Settings of/) === undefined);
  expect(frame).toContain('the new settings are saved');
  expect(p.failures).toEqual([]);
}, 240_000);

test('Records that can\'t be read: said with what is wrong, deleted once the name is typed', async () => {
  s = await open('placesUnreadable');
  const p = s;
  const go = () => queryAllByRole(tree(p), 'button', { name: new RegExp(`^${lost.go}`) });
  const frame = await until(p, () => go().length === 2);
  expect(go()).toHaveLength(2);
  expect(frame).toContain(lost['why.damaged']);
  act(go()[0]!, 'press');
  const ask = () => windowOf(p, 'alertdialog', /^Delete record 1/) ?? windowOf(p, 'dialog', /^Delete record 1/);
  await until(p, () => ask() !== undefined);
  const yes = () => queryAllByRole(within(ask()!), 'button', { name: lost.yes })[0];
  expect(yes()?.states.disabled).toBe(true);
  act(queryAllByRole(within(ask()!), 'textbox')[0]!, 'type', 'Record 1');
  await until(p, () => yes()?.states.disabled !== true);
  act(yes()!, 'press');
  await until(p, () => go().length === 1);
  expect(go()).toHaveLength(1);
  expect(p.failures).toEqual([]);
}, 240_000);
