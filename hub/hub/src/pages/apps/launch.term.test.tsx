// The Apps page in a terminal, pressed: what an Open may and may not do.
//   - Show on a web app that runs hands its whole address to the host browser, once;
//   - Install on a coding agent that is not there starts no app;
//   - "Change how it opens" opens over the shelf, and closing it leaves the shelf as it was;
//   - an Open whose answer is lost says it may have gone through, never "failed", and the app is not opened twice.
// The list of launches is module state (parts/ops.ts) that a fixture session never clears: each test starts from none.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, semanticsOf, type SemNode } from '../../term/prim/semantics';
import kit from '../../kit/strings.en.json';
import { ops } from './parts/ops';
import shelf from './shelf/strings.en.json';
import strings from './strings.en.json';

let s: PageSession | null = null;
beforeEach(() => ops.reset());
afterEach(() => { s?.close(); s = null; ops.reset(); });

const fill = (text: string, v: Record<string, string>): string => Object.entries(v).reduce((acc, [k, x]) => acc.replaceAll(`{{${k}}}`, x), text);
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const flat = (ns: readonly SemNode[], out: SemNode[] = []): SemNode[] => { for (const n of ns) { out.push(n); flat(n.children, out); } return out; };
const says = (text: string): boolean => flat(tree()).some((n) => n.name.includes(text) || (n.description ?? '').includes(text));
const find = (role: string, name: string): SemNode | undefined => flat(tree()).find((n) => n.role === role && n.name === name);
async function until(ok: () => boolean): Promise<void> { for (let i = 0; i < 12 && !ok(); i++) await s!.settle(); }
async function press(get: () => SemNode | undefined): Promise<void> {
  await until(() => get() !== undefined);
  expect(get()).toBeDefined();
  act(get()!, 'press');
  await s!.settle();
}
const clean = (): void => { expect(s!.failures).toEqual([]); expect(s!.trapsAt).toEqual([]); };
async function open(fx: string, openExternal?: (url: string) => void): Promise<void> {
  s = await renderPage({ page: 'apps', fx, path: '/apps', cols: 120, rows: 40, ...(openExternal ? { openExternal } : {}) });
  await until(() => says('JupyterLab'));
  clean();
}

test('Show on a web app that runs hands its whole address to the host browser, once', async () => {
  const opened: string[] = [];
  await open('many', (u) => { opened.push(u); });
  const fx = (await import('./fixtures')).default as unknown as { states: { many: { opened: { data: { name: string; urls: { web?: string } }[] } } } };
  const url = fx.states.many.opened.data.find((r) => r.name === 'JupyterLab')?.urls.web;
  expect(url).toMatch(/^https:\/\//);
  // The terminal names an outside link by its word alone: it is the Show just before the tile's own menu.
  await press(() => {
    const all = flat(tree()).filter((n) => n.role === 'link' || n.role === 'button');
    const menu = all.findIndex((n) => n.name === fill(shelf.menuName, { name: 'JupyterLab' }));
    return all[menu - 1]?.name === shelf.show ? all[menu - 1] : undefined;
  });
  expect(opened).toEqual([url!]);
  clean();
}, 240_000);

test('Install on a coding agent that is not there starts no app', async () => {
  await open('many');
  const name = fill(shelf.installName, { name: 'Codex CLI' });
  await press(() => find('link', name) ?? find('button', name));
  expect(ops.get().launches).toEqual([]);
  clean();
}, 240_000);

test('"Change how it opens" stands over the shelf, and closing it leaves the shelf as it was', async () => {
  await open('many');
  await press(() => find('button', fill(shelf.menuName, { name: 'btop' })));
  await press(() => flat(tree()).find((n) => n.role === 'menuitem' && n.name.startsWith(shelf['view.change'])));
  const title = fill(strings['opt.title'], { name: 'btop' });
  await until(() => find('dialog', title) !== undefined);
  expect(find('dialog', title)).toBeDefined();
  await s!.keys.press('escape');
  await until(() => find('dialog', title) === undefined);
  expect(find('dialog', title)).toBeUndefined();
  expect(find('button', fill(shelf.openName, { name: 'btop' }))).toBeDefined();
  expect(ops.get().launches).toEqual([]);
  clean();
}, 240_000);

test('an Open whose answer is lost says it may have gone through, never "failed", and the app is not opened twice', async () => {
  await open('launch-pending');
  await press(() => find('button', fill(shelf.openName, { name: 'JupyterLab' })));
  const title = fill(strings['outcome.launch.title'], { name: 'JupyterLab' });
  await until(() => says(title));
  expect(says(title)).toBe(true);
  expect(find('button', kit['outcome.pending.check'])).toBeDefined();
  for (const no of [kit['outcome.failed.title'], fill(strings['launcher.failed'], { name: 'JupyterLab' }), fill(shelf['view.didnt'], { name: 'JupyterLab' })]) expect(says(no)).toBe(false);
  expect(ops.get().launches).toHaveLength(1);
  // Nowhere on the page is there an Open for it now: what stands is Show, its own view.
  expect(find('button', fill(shelf.openName, { name: 'JupyterLab' }))).toBeUndefined();
  clean();
}, 240_000);
