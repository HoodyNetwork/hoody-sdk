// The Apps page in a terminal: Escape in an app's own view, and in the list of opened apps, leads back to the shelf, with the
// focus on that app. On the shelf Escape leaves the page as it is.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, focusedNode, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { ops } from './parts/ops';
import shelf from './shelf/strings.en.json';
import app from './strings.en.json';

let s: PageSession | null = null;
beforeEach(() => ops.reset());
afterEach(() => { s?.close(); s = null; ops.reset(); });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const names = (ns: readonly SemNode[]): string[] => ns.flatMap((n) => [n.name ?? '', ...names(n.children)]);
const until = async (ok: () => boolean): Promise<void> => { for (let i = 0; i < 12 && !ok(); i++) await s!.settle(); };
const say = (key: keyof typeof shelf, name: string): string => shelf[key].replace('{{name}}', name);
const onShelf = (): boolean => names(tree()).includes(say('openName', 'GIMP'));

test.each([
  ['/apps?app=gimp', say('openName', 'GIMP')],
  // JupyterLab runs: its button is a link, which the terminal names by its word alone.
  ['/apps?app=run%3Aa1b2c3', shelf.show],
] as const)('%s: Escape leads back to the shelf, the focus on that app', async (path, on) => {
  s = await renderPage({ page: 'apps', path, cols: 120, rows: 40 });
  await until(() => names(tree()).includes(shelf.back));
  expect(names(tree())).toContain(shelf.back);
  await s.keys.press('escape');
  await until(() => onShelf() && focusedNode(tree())?.name === on);
  expect(onShelf()).toBe(true);
  expect(focusedNode(tree())?.name).toBe(on);
  expect(s.failures).toEqual([]);
}, 120_000);

test('an app opened from the list of opened apps: Escape leads back to that list, the focus in its row; once more, to the shelf', async () => {
  s = await renderPage({ page: 'apps', path: '/apps?app=opened', cols: 120, rows: 40 });
  const flat = (ns: readonly SemNode[]): SemNode[] => ns.flatMap((n) => [n, ...flat(n.children)]);
  const row = () => flat(tree()).find((n) => n.role === 'link' && n.name === 'btop');
  await until(() => row() !== undefined);
  act(row()!, 'press');
  await until(() => names(tree()).includes(say('view.failed', 'btop')));
  expect(names(tree())).toContain(say('view.failed', 'btop'));
  await s.keys.press('escape');
  await until(() => row() !== undefined && focusedNode(tree())?.name === say('againName', 'btop'));
  expect(onShelf()).toBe(false);
  // The other opened apps stand there too: it is the list, not the app's own view.
  expect(names(tree())).toContain('JupyterLab');
  expect(focusedNode(tree())?.name).toBe(say('againName', 'btop'));
  // Words that leave its row out, and taken out again: the focus stays in the field.
  await s.keys.press('/');
  await until(() => focusedNode(tree())?.name === app.search);
  await s.keys.type('j');
  await until(() => row() === undefined);
  expect(row()).toBeUndefined();
  await s.keys.press('backspace');
  await until(() => row() !== undefined);
  await s.settle();
  expect(row()).toBeDefined();
  expect(focusedNode(tree())?.name).toBe(app.search);
  // The first Escape leaves the field, the next one the list.
  await s.keys.press('escape');
  await s.settle();
  await s.keys.press('escape');
  await until(onShelf);
  expect(onShelf()).toBe(true);
  expect(s.failures).toEqual([]);
}, 120_000);

test('come back once: words typed and taken out again leave the focus in the field', async () => {
  s = await renderPage({ page: 'apps', path: '/apps?app=gimp', cols: 120, rows: 40 });
  await until(() => names(tree()).includes(shelf.back));
  await s.keys.press('escape');
  await until(() => onShelf() && focusedNode(tree())?.name === say('openName', 'GIMP'));
  expect(focusedNode(tree())?.name).toBe(say('openName', 'GIMP'));
  await s.keys.press('/');
  await until(() => focusedNode(tree())?.name === shelf.search);
  expect(focusedNode(tree())?.name).toBe(shelf.search);
  await s.keys.type('q');
  await until(() => !onShelf());
  expect(onShelf()).toBe(false);
  await s.keys.press('backspace');
  await until(onShelf);
  await s.settle();
  expect(onShelf()).toBe(true);
  expect(focusedNode(tree())?.name).toBe(shelf.search);
}, 120_000);

test('the list of opened apps: Escape leads back to the shelf, and stays there', async () => {
  s = await renderPage({ page: 'apps', path: '/apps?app=opened', cols: 120, rows: 40 });
  await until(() => names(tree()).some((n) => n.includes('btop')));
  expect(onShelf()).toBe(false);
  await s.keys.press('escape');
  await until(onShelf);
  expect(onShelf()).toBe(true);
  await s.keys.press('escape');
  await s.settle();
  expect(onShelf()).toBe(true);
  expect(s.failures).toEqual([]);
}, 120_000);
