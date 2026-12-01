// Files in the terminal: a folder that shows a state in place of its list starts with the state's own action focused,
// so Enter does what the key line says.
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | a folder that is not there any more | "Up one folder" in the state is the focused control |
// | 2 | a folder address that is not valid | "Go to the top folder" is the focused control |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function focusAfter(path: string, words: string): Promise<string | undefined> {
  s = await renderPage({ page: 'files', cols: 120, rows: 40, path });
  const p = s;
  let frame = await p.settle();
  for (let i = 0; i < 40 && !frame.includes(words); i++) { await pause(250); frame = await p.settle(); }
  expect(frame).toContain(words);
  for (let i = 0; i < 8 && !focusedNode(tree(p)); i++) { await pause(250); await p.settle(); }
  return focusedNode(tree(p))?.name;
}

test('a folder that is gone: Up one folder has the focus', async () => {
  expect(await focusAfter('/files?a=atlas.00a1&ap=%2Fnope', strings['pr.gone'])).toBe(strings['action.parent']);
}, 240_000);

test('a folder address that is not valid: Go to the top folder has the focus', async () => {
  expect(await focusAfter('/files?a=atlas.00a1&ap=%2Fsrv%2F..%2F..', strings['path.bad'])).toBe(strings['action.top']);
}, 240_000);
