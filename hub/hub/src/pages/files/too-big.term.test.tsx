// Files in the terminal: a folder with too many items to list.
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | tooBig state | the state offers its own way forward, a button to Use from your PC, and pressing it opens that tab |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import pc from './pc/pc.strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('too many items: Use from your PC is one press away', async () => {
  s = await renderPage({ page: 'files', fx: 'tooBig', cols: 120, rows: 40 });
  const p = s;
  const way = () => queryAllByRole(tree(p), 'button', { name: pc['tab.pc'] })[0];
  const tab = () => queryAllByRole(tree(p), 'tab', { name: pc['tab.pc'] })[0];
  await p.settle();
  for (let i = 0; i < 40 && !way(); i++) { await pause(250); await p.settle(); }
  expect(way()).toBeDefined();
  expect(tab()?.states.selected ?? false).toBe(false);
  act(way()!, 'press');
  for (let i = 0; i < 40 && tab()?.states.selected !== true; i++) { await pause(250); await p.settle(); }
  expect(tab()?.states.selected).toBe(true);
}, 240_000);
