// The OpenAPI window on 80 columns: what it says under its title is drawn whole. The window is as tall as the screen there, and the
// text gave up its last line ("… on GitHub and on") although only the body scrolls.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('80x24: the text under the title has its last line', async () => {
  s = await renderPage({ page: 'api', path: '/api?view=overview', cols: 80, rows: 24 });
  await s.settle();
  const renderer = s.renderer as unknown as { root: never; stdin: never };
  const flat = (nodes: readonly SemNode[]): SemNode[] => nodes.flatMap((n) => [n, ...flat(n.children)]);
  const all = (): SemNode[] => flat(semanticsOf({ root: renderer.root, stdin: renderer.stdin }));
  const row = all().find((n) => n.role === 'button' && n.name.startsWith(strings['spec.title']));
  expect(row).toBeDefined();
  act(row!, 'press');
  await s.settle();
  const frame = await s.settle();
  const words = frame.split('\n').map((l) => l.split('│')[1] ?? '').join(' ').replace(/\s+/g, ' ');
  expect(words, frame).toContain(strings['spec.desc']);
  expect(s.trapsAt).toEqual([]);
  expect(s.failures).toEqual([]);
}, 240_000);
