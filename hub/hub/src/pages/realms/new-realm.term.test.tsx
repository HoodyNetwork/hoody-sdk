// New realm in the terminal (view.tsx, logic.ts engine, fixtures.ts): the flows a person goes through, pinned on the
// fake server's record of every write (realmSends), so a test sees what was SENT, not only what was drawn.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Name, pick a computer, Create: one name write, one write of that computer, then the page goes on (the window is gone) | 'made' |
// | 2 | A reserved word or a taken name shows its rule under the field and Create keeps the form; nothing is sent | 'name rules' |
// | 3 | A lost name answer: Check again only reads (no second write) and Try again is offered only once a read showed the name absent | 'name unknown' |
// | 4 | A held computer write: Stop tracking asks first (Cancel keeps it), confirming frees it without sending anything | 'held stop tracking' |
// | 5 | With the name's outcome unknown, choosing another page asks to stay; Cancel stays, Leave goes | 'leave guard' |
// | 6 | A shared-access session at 80x24 shows the no-access sentences whole, with no way to make a realm | 'pinned' |
// | 7 | With 24 computers picked at 80x24, the window says how many and shows every name before Create: the first at once, the rest behind one button | 'many picked' |
// | 8 | Select all under a search takes only the computers shown, and one picked before and hidden now stays: Create writes these and no other | 'select all under a search' |
import { afterEach, expect, test } from 'bun:test';
import { fixtureWorld } from '@core';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { frameShows } from '../../../scripts/term/wait-text';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { openMenu } from '../../term/shell/menus-store';
import { manyExtra, realmSends } from './fixtures';
import rs from './strings.en.json';
import ps from '../../kit/pick/strings.en.json';
import fo from '../../kit/forms/forms.strings.en.json';
import os from '../../kit/overlays/strings.en.json';
import tsh from '../../term/shell/strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const below = (n: SemNode): SemNode[] => n.children.flatMap((c) => [c, ...below(c)]);
const fold = (x: string) => x.replace(/\s+/g, ' ').trim().toLowerCase();
const fill = (x: string, v: Record<string, string | number>) => x.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k]));
/** On screen, or in the tree (a sentence the frame wraps or a pane cuts is still read whole there). */
function shows(text: string): boolean {
  if (frameShows(s!.frame, text)) return true;
  const want = fold(text);
  return tree().flatMap((n) => [n, ...below(n)]).some((n) => fold(n.name).includes(want) || fold(n.description ?? '').includes(want));
}
async function until(ok: () => boolean, tries = 50): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    await s!.settle();
    if (ok()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  await s!.settle();
  return ok();
}
const buttons = (name: string, scope: SemNode[] = tree()) => queryAllByRole(scope, 'button', { name });
const enabled = (ns: SemNode[]) => ns.filter((n) => !n.states.disabled);
async function press(name: string, scope?: SemNode[]) {
  const b = enabled(buttons(name, scope))[0];
  if (!b) throw new Error(`no enabled button "${name}"`);
  act(b, 'press');
  await s!.settle();
}
const dialog = (title: string): SemNode | null => [...queryAllByRole(tree(), 'alertdialog', { name: title }), ...queryAllByRole(tree(), 'dialog', { name: title })][0] ?? null;

// What the fake server received: the realm-name map writes and the computer writes.
const nameSends = () => realmSends.filter((x) => x.path.endsWith('/hoody.realm-aliases'));
const computerSends = () => realmSends.filter((x) => /\/computers\//.test(x.path));
const mapOf = (body: unknown) => JSON.parse(String((body as { value?: unknown } | null)?.value ?? '{}')) as Record<string, string>;

// The first clause of each long outcome sentence (as shots.ts waits on them): enough to tell them apart.
const mayNotSave = rs['name.mayNotSave'].split(':')[0]!;
const notSeen = rs['name.notSeen'].split(',')[0]!;
const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;

/** The New realm window: one form with Create, then what Create did. The list of realms stands behind it. */
const win = (): SemNode | null => dialog(rs.title);
const inWin = (): SemNode[] => { const w = win(); return w ? [w] : []; };
const nameField = (): SemNode | undefined => queryAllByRole(inWin(), 'textbox', { name: rs['name.label'] })[0];
/** The form is still there: the name can be typed and Create can be pressed (gone as soon as Create starts). */
const onForm = () => !!nameField() && enabled(buttons(rs.create, inWin())).length === 1;

/** In the window: start with computers you have, open their list, tick this one, close the list. */
async function pickInWindow(computer: string) {
  const start = () => queryAllByRole(inWin(), 'radio', { name: new RegExp(`^${rs['new.with']}`) })[0];
  expect(start()).toBeDefined();
  act(start()!, 'press');
  const field = () => enabled(queryAllByRole(inWin(), 'button', { name: new RegExp(`${rs['summary.computers']}$`) }))[0];
  expect(await until(() => start()?.states.checked === true && !!field())).toBe(true);
  // With none chosen there is nothing to add: Create waits for a computer.
  expect(enabled(buttons(rs.create, inWin()))).toEqual([]);
  act(field()!, 'press');
  const list = () => dialog(rs['summary.computers']);
  const line = () => { const l = list(); return l ? queryAllByRole([l], 'checkbox', { name: new RegExp(`^${computer}(\\s|$)`) }) : []; };
  expect(await until(() => line().length > 0)).toBe(true);
  expect(line()).toHaveLength(1);
  act(line()[0]!, 'press');
  expect(await until(() => line()[0]?.states.checked === true)).toBe(true);
  await s!.keys.press('escape');
  expect(await until(() => !list())).toBe(true);
  // Only the list closed: the window and the name typed in it stay.
  expect(win()).not.toBeNull();
}

/** The open list of computers in the window, its lines, and the way in and out of it. */
const inList = (): SemNode[] => { const l = dialog(rs['summary.computers']); return l ? [l] : []; };
const ticks = (computer = ''): SemNode[] => queryAllByRole(inList(), 'checkbox', computer ? { name: new RegExp(`^${computer}(\\s|$)`) } : {});
async function openList() {
  const start = queryAllByRole(inWin(), 'radio', { name: new RegExp(`^${rs['new.with']}`) })[0]!;
  if (start.states.checked !== true) act(start, 'press');
  const field = () => enabled(queryAllByRole(inWin(), 'button', { name: new RegExp(rs['summary.computers']) }))[0];
  expect(await until(() => !!field())).toBe(true);
  act(field()!, 'press');
  expect(await until(() => inList().length === 1)).toBe(true);
}
async function closeList() {
  await s!.keys.press('escape');
  expect(await until(() => inList().length === 0)).toBe(true);
  expect(win()).not.toBeNull();
}

/** The name, a computer picked or none, Create: all in the one window. */
async function create(name: string, computer: string | null) {
  expect(await until(() => !!nameField())).toBe(true);
  act(nameField()!, 'type', name);
  await s!.settle();
  if (computer) await pickInWindow(computer);
  expect(await until(onForm)).toBe(true);
  // Nothing is sent before Create.
  expect(realmSends).toEqual([]);
  await press(rs.create, inWin());
}

test('made', async () => {
  s = await renderPage({ page: 'realms', path: '/realms/new', cols: 120, rows: 40 });
  await create('Studio', atlas.name);
  // A full success closes the window for the new realm's own page at once.
  expect(await until(() => computerSends().length === 1 && !win())).toBe(true);
  expect(nameSends()).toHaveLength(1);
  const map = mapOf(nameSends()[0]!.body);
  const id = Object.keys(map).find((k) => map[k] === 'Studio');
  expect(id).toMatch(/^[0-9a-f]{24}$/);
  // atlas joins the new realm and keeps every realm it had.
  const sent = computerSends()[0]!;
  expect(sent.path).toContain(atlas.id);
  const ids = (sent.body as { realm_ids: string[] }).realm_ids;
  expect(ids).toContain(id!);
  for (const had of atlas.realm_ids) expect(ids).toContain(had);
  expect(s.failures).toEqual([]);
}, 240_000);

test('name rules', async () => {
  s = await renderPage({ page: 'realms', path: '/realms/new', cols: 120, rows: 40 });
  expect(await until(onForm)).toBe(true);
  // A word the Hub uses (the sidecar's reserved list: all, none, every, any, global).
  act(nameField()!, 'type', 'all');
  await s.settle();
  await press(rs.create, inWin());
  expect(await until(() => shows(fill(rs['name.reserved'], { word: 'all' })))).toBe(true);
  // The form stays (it goes as soon as Create starts), and nothing was sent.
  expect(onForm()).toBe(true);
  expect(realmSends).toEqual([]);
  // A name another realm has (the fixture world's first realm).
  act(nameField()!, 'setValue', fixtureWorld.realms[0]!.name);
  await s.settle();
  await press(rs.create, inWin());
  expect(await until(() => shows(rs['name.taken']))).toBe(true);
  expect(onForm()).toBe(true);
  expect(realmSends).toEqual([]);
}, 240_000);

test('name unknown', async () => {
  s = await renderPage({ page: 'realms', fx: 'nameLost', path: '/realms/new', cols: 120, rows: 40 });
  await create('Studio', null);
  expect(await until(() => shows(mayNotSave))).toBe(true);
  expect(nameSends()).toHaveLength(1);
  // Unknown is not a proof the name is absent: no second write is offered yet.
  expect(buttons(rs['name.tryAgain'])).toEqual([]);
  expect(buttons(fo['outcome.retry'])).toEqual([]);
  await press(fo['outcome.check']);
  expect(await until(() => shows(notSeen))).toBe(true);
  expect(nameSends()).toHaveLength(1);
  // The read showed the name absent: now a new write may be asked for, and only that sends.
  expect(enabled(buttons(rs['name.tryAgain']))).toHaveLength(1);
  await press(rs['name.tryAgain']);
  expect(await until(() => nameSends().length === 2)).toBe(true);
  expect(mapOf(nameSends()[1]!.body)).toMatchObject(mapOf(nameSends()[0]!.body));
}, 240_000);

test('held stop tracking', async () => {
  s = await renderPage({ page: 'realms', fx: 'computerHeld', path: '/realms/new', cols: 120, rows: 40 });
  await create('Studio', atlas.name);
  expect(await until(() => enabled(buttons(rs['items.dismissHeld'])).length > 0)).toBe(true);
  expect(computerSends()).toHaveLength(1);
  await press(rs['items.dismissHeld']);
  expect(await until(() => !!dialog(rs['dismiss.title']))).toBe(true);
  await press(os.cancel, [dialog(rs['dismiss.title'])!]);
  expect(await until(() => !dialog(rs['dismiss.title']))).toBe(true);
  expect(enabled(buttons(rs['items.dismissHeld']))).toHaveLength(1);
  await press(rs['items.dismissHeld']);
  expect(await until(() => !!dialog(rs['dismiss.title']))).toBe(true);
  await press(rs['dismiss.go'], [dialog(rs['dismiss.title'])!]);
  expect(await until(() => !dialog(rs['dismiss.title']) && buttons(rs['items.dismissHeld']).length === 0)).toBe(true);
  // Freeing the hold sends nothing: the earlier write is the only one.
  expect(computerSends()).toHaveLength(1);
  expect(nameSends()).toHaveLength(1);
}, 240_000);

test('leave guard', async () => {
  s = await renderPage({ page: 'realms', fx: 'nameLost', path: '/realms/new', cols: 120, rows: 40 });
  await create('Studio', null);
  expect(await until(() => shows(mayNotSave))).toBe(true);
  // Another page through the shell's page list (New realm is not in it, so its first row is another page).
  const leave = async () => {
    openMenu('nav');
    expect(await until(() => frameShows(s!.frame, tsh['nav.title']))).toBe(true);
    await s!.keys.press('enter');
    expect(await until(() => !!dialog(rs['leave.title']))).toBe(true);
  };
  await leave();
  await press(os.cancel, [dialog(rs['leave.title'])!]);
  expect(await until(() => !dialog(rs['leave.title']))).toBe(true);
  expect(shows(mayNotSave)).toBe(true);
  expect(win()).not.toBeNull();
  await leave();
  await press(rs['leave.go'], [dialog(rs['leave.title'])!]);
  expect(await until(() => !dialog(rs['leave.title']) && !win() && !shows(mayNotSave))).toBe(true);
  // Leaving sends nothing more.
  expect(nameSends()).toHaveLength(1);
}, 240_000);

test('pinned', async () => {
  s = await renderPage({ page: 'realms', fx: 'pinned', path: '/realms/new', cols: 80, rows: 24 });
  expect(await until(() => frameShows(s!.frame, rs['pinned.title']))).toBe(true);
  // Whole sentences on screen (the frame, not the tree): nothing cut at 80 columns.
  expect(frameShows(s.frame, rs['pinned.title'])).toBe(true);
  expect(frameShows(s.frame, rs['pinned.body'])).toBe(true);
  expect(buttons(rs.next)).toEqual([]);
  expect(buttons(rs.create)).toEqual([]);
  expect(queryAllByRole(tree(), 'textbox', { name: rs['name.label'] })).toEqual([]);
  expect(s.failures).toEqual([]);
}, 240_000);

test('many picked', async () => {
  s = await renderPage({ page: 'realms', fx: 'many', path: '/realms/new', cols: 80, rows: 24 });
  expect(await until(() => !!nameField())).toBe(true);
  act(nameField()!, 'type', 'Studio');
  await s.settle();
  await openList();
  // The whole list is there before all of it is taken.
  expect(await until(() => ticks().length > 0 && enabled(buttons(ps.all, inList())).length === 1)).toBe(true);
  await press(ps.all, inList());
  await closeList();
  const all = [...fixtureWorld.computers.map((c) => c.name), ...manyExtra.map((x) => x.name)];
  expect(all).toHaveLength(24);
  // The closed field says how many, the first six stand under it, and a button opens the rest.
  expect(await until(() => shows(fill(ps.count_other, { count: all.length })))).toBe(true);
  const rest = fill(rs['summary.andMore'], { n: all.length - 6 });
  const seen = new Set<string>();
  let counted = false;
  const look = () => {
    // On screen (the frame, not the tree: a name the frame cuts is still in the tree).
    for (const n of all) if (frameShows(s!.frame, n)) seen.add(n);
    counted ||= frameShows(s!.frame, fill(ps.count_other, { count: all.length }));
  };
  look();
  await press(rest, inWin());
  expect(await until(() => enabled(buttons(rs['summary.less'], inWin())).length === 1)).toBe(true);
  // Then the window is walked a screen at a time, up to its top and down to its end.
  for (const key of ['pageup', 'pageup', 'pageup', 'pageup', ...Array.from({ length: 8 }, () => 'pagedown')]) {
    look();
    await s.keys.press(key);
    await s.settle();
  }
  look();
  expect(all.filter((n) => !seen.has(n))).toEqual([]);
  expect(counted).toBe(true);
  // Nothing is made by looking.
  expect(realmSends).toEqual([]);
  expect(s.failures).toEqual([]);
}, 240_000);

test('select all under a search', async () => {
  s = await renderPage({ page: 'realms', fx: 'many', path: '/realms/new', cols: 120, rows: 40 });
  expect(await until(() => !!nameField())).toBe(true);
  act(nameField()!, 'type', 'Studio');
  await s.settle();
  await pickInWindow(atlas.name);
  await openList();
  expect(await until(() => ticks(atlas.name).length === 1)).toBe(true);
  // The list takes the focus with its search: typing searches at once.
  await s.keys.type('node-0');
  expect(await until(() => ticks(atlas.name).length === 0 && ticks('node-01').length === 1 && ticks('node-10').length === 0)).toBe(true);
  await press(ps.all, inList());
  // All that is shown is in now, so there is nothing left to take.
  expect(await until(() => ticks('node-01')[0]?.states.checked === true && enabled(buttons(ps.all, inList())).length === 0)).toBe(true);
  await closeList();
  expect(await until(onForm)).toBe(true);
  expect(realmSends).toEqual([]);
  await press(rs.create, inWin());
  // Counted once the window is gone: everything it had to write is written then.
  expect(await until(() => computerSends().length > 0 && !win(), 100)).toBe(true);
  // atlas and node-01 to node-09, once each (fixtures.ts manyRows: the ids count up with the names).
  const sent = computerSends().filter((x) => x.method === 'PUT').map((x) => /[0-9a-f]{24}/.exec(x.path)?.[0]);
  expect(sent.sort()).toEqual([atlas.id, ...Array.from({ length: 9 }, (_, i) => `c0a7159${String(i).padStart(17, '0')}`)].sort());
  expect(s.failures).toEqual([]);
}, 240_000);
