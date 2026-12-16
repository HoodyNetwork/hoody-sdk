// The Overview's OpenAPI description in a terminal: the two files' pages on GitHub show their whole address (as the
// page's Links section shows its addresses), and the two raw addresses (what an importer takes by URL) are drawn whole as copyable lines, before
// the package commands.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, getByRef, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const GITHUB = ['https://github.com/HoodyNetwork/hoody-sdk/blob/main/generated/openapi.public.json', 'https://github.com/HoodyNetwork/hoody-sdk/blob/main/generated/openapi.public.yaml'];
const RAW = ['https://raw.githubusercontent.com/HoodyNetwork/hoody-sdk/main/generated/openapi.public.json', 'https://raw.githubusercontent.com/HoodyNetwork/hoody-sdk/main/generated/openapi.public.yaml'];

test('Overview: the GitHub pages show their address, the raw addresses are drawn whole, then the package commands', async () => {
  s = await renderPage({ page: 'api', path: '/api?view=overview', cols: 200, rows: 100 });
  const start = await s.settle();
  expect(start).toContain(strings['agent.title']);
  const renderer = s.renderer as unknown as { root: never; stdin: never };
  const tree = semanticsOf({ root: renderer.root, stdin: renderer.stdin });
  const flat = (nodes: SemNode[]): SemNode[] => nodes.flatMap((n) => [n, ...flat(n.children)]);
  const toggle = flat(tree).find((n) => n.name === strings['spec.title']);
  expect(toggle).toBeDefined();
  act(getByRef(tree, toggle!.ref), 'press');
  const frame = await s.settle();
  const rows = frame.split('\n');
  const at = (text: string): number => rows.findIndex((r) => r.includes(text));
  expect(at(strings['spec.title'])).toBeGreaterThan(-1);
  // The description stands at a reading width, so its sentence wraps even on a wide screen: read the pane's rows
  // (right of the sidebar's rule, without the card's sides) as one line.
  expect(rows.map((r) => r.slice(r.indexOf('│') + 1).replace(/│/g, ' ')).join(' ').replace(/\s+/g, ' ')).toContain('is in the hoody-sdk repository on GitHub and on npm');
  expect(at(strings['spec.github.json'])).toBeGreaterThan(at(strings['spec.title']));
  expect(at(strings['spec.github.yaml'])).toBeGreaterThan(at(strings['spec.github.json']));
  for (const u of GITHUB) expect(at(u)).toBeGreaterThan(at(strings['spec.title']));
  expect(at(strings['spec.raw'])).toBeGreaterThan(at(GITHUB[1]!));
  for (const u of RAW) expect(at(u)).toBeGreaterThan(at(strings['spec.raw']));
  expect(at(strings['spec.pkg'])).toBeGreaterThan(at(RAW[1]!));
  expect(at('npm install hoody-sdk')).toBeGreaterThan(at(strings['spec.pkg']));
  expect(s.trapsAt).toEqual([]);
  expect(s.failures).toEqual([]);
}, 240_000);
