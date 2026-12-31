// The Overview's OpenAPI description in a terminal: its row opens a window with the two raw addresses (what an importer
// takes by URL) as copyable lines, whole though they wrap, before the package commands. The links to the files' pages on
// GitHub are the browser's only.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const RAW = ['https://raw.githubusercontent.com/HoodyNetwork/hoody-sdk/main/generated/openapi.public.json', 'https://raw.githubusercontent.com/HoodyNetwork/hoody-sdk/main/generated/openapi.public.yaml'];

test('Overview: the OpenAPI window has both raw addresses whole, then the package commands', async () => {
  s = await renderPage({ page: 'api', path: '/api?view=overview', cols: 200, rows: 100 });
  await s.settle();
  const renderer = s.renderer as unknown as { root: never; stdin: never };
  const flat = (nodes: readonly SemNode[]): SemNode[] => nodes.flatMap((n) => [n, ...flat(n.children)]);
  const all = (): SemNode[] => flat(semanticsOf({ root: renderer.root, stdin: renderer.stdin }));
  const row = all().find((n) => n.role === 'button' && n.name.startsWith(strings['spec.title']));
  expect(row).toBeDefined();
  act(row!, 'press');
  await s.settle();
  const frame = await s.settle();
  const box = all().find((n) => n.role === 'dialog' && n.name === strings['spec.title'])?.box;
  expect(box).toBeDefined();
  // An address wraps at the window's width: read the window's own cells without the breaks, its rules and the copy buttons.
  const [x, y, w, h] = box!;
  const flush = frame.split('\n').slice(y, y + h).map((l) => [...l].slice(x, x + w).join('')).join('').replace(/\[copy\]/g, '').replace(/[│\s]+/g, '');
  const at = (text: string): number => flush.indexOf(text.replace(/\s+/g, ''));
  for (const u of RAW) expect(at(u)).toBeGreaterThan(-1);
  expect(at(strings['spec.pkg'])).toBeGreaterThan(at(RAW[1]!));
  expect(at('npm install hoody-sdk')).toBeGreaterThan(at(strings['spec.pkg']));
  expect(s.trapsAt).toEqual([]);
  expect(s.failures).toEqual([]);
}, 240_000);
