// A computer made without the Hoody Kit, in a terminal: "Open on" has its website and SSH and no empty line for programs,
// and the row menu's "Open terminal" is off with the reason (nothing answers at a program's address there).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import exit from './parts/ExitIp.strings.en.json';
import fw from './parts/Firewall.strings.en.json';
import proxy from './parts/ConnectProxy.strings.en.json';
import strings from './strings.en.json';
import { interpolate } from '@kit';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };

/** The answer with every computer in it (a record with a project and a `hoody_kit`) made without the Kit. */
const bare = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(bare);
  if (!v || typeof v !== 'object') return v;
  const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, bare(x)]));
  return 'project_id' in o && 'hoody_kit' in o ? { ...o, hoody_kit: false } : o;
};
const open = async (path: string): Promise<string> => {
  s = await renderPage({ page: 'computers', path, cols: 120, rows: 40, wrapHoody: (inner) => async (...a) => bare(await inner(...a)) as never });
  return s.settle();
};

test('"Open on atlas" has the website and SSH only, on its first line', async () => {
  const frame = await open('/computers?sel=atlas.00a1');
  const list = queryAllByRole(tree(), 'list', { name: strings['uses.title'].replace('{{name}}', 'atlas') });
  expect(list, frame).toHaveLength(1);
  const names = queryAllByRole(list, 'button').map((n) => n.name);
  expect(names, frame).toHaveLength(2);
  expect(names[0]).toContain(strings['use.site.name']);
  expect(names[1]).toContain(strings['use.ssh.name']);
  expect(s!.failures).toEqual([]);
}, 240_000);

test('Connect says why it has no program link', async () => {
  const frame = await open('/computers?sel=atlas.00a1&tab=connect');
  const headings = (name: string) => queryAllByRole(tree(), 'heading', { name });
  expect(headings(strings['ssh.title']), frame).toHaveLength(1);
  expect(headings(strings['connect.links']), frame).toHaveLength(1);
  expect(headings(strings['connect.api']), frame).toHaveLength(0);
  expect(queryAllByRole(tree(), 'button', { name: new RegExp(strings['connect.api']) }), frame).toHaveLength(0);
  expect(s!.failures).toEqual([]);
}, 240_000);

test('Network has the firewall, no exit and no proxy address', async () => {
  const frame = await open('/computers?sel=atlas.00a1&tab=network');
  const headings = (name: string) => queryAllByRole(tree(), 'heading', { name });
  expect(headings(fw['fw.title']), frame).toHaveLength(1);
  expect(headings(exit['exit.title']), frame).toHaveLength(0);
  expect(headings(proxy['proxy.title'].replace('{{name}}', 'atlas')), frame).toHaveLength(0);
  expect(s!.failures).toEqual([]);
}, 240_000);

for (const tab of ['run', 'programs'] as const) {
  test(`${tab}: says why it has nothing to offer`, async () => {
    // The page's side only: a sentence over two lines has the menu on the left between its halves.
    const frame = (await open(`/computers?sel=atlas.00a1&tab=${tab}`)).split('\n').map((line) => line.slice(line.indexOf('│') + 1)).join(' ').replace(/\s+/g, ' ');
    const key = tab === 'run' ? 'run.noKit' : 'prog.noKit';
    expect(frame).toContain(interpolate(strings[key], { name: 'atlas' }));
    expect(frame).toContain(strings[`${key}.body`]);
    expect(queryAllByRole(tree(), 'textbox', { name: strings['run.label'] }), frame).toHaveLength(0);
    expect(s!.failures).toEqual([]);
  }, 240_000);
}

test('the row menu\'s "Open terminal" is off and says why', async () => {
  await open('/computers');
  await s!.keys.press('.');
  const frame = await s!.settle();
  const item = queryAllByRole(tree(), 'menuitem', { name: strings['menu.openTerminal'] })[0];
  expect(item, frame).toBeDefined();
  expect(item!.states.disabled, frame).toBe(true);
  // Said by the entry itself or on a line of the menu.
  expect(`${item!.description ?? ''} ${frame.replace(/\s+/g, ' ')}`).toContain(strings['menu.noTerminal']);
  expect(s!.failures).toEqual([]);
}, 240_000);
