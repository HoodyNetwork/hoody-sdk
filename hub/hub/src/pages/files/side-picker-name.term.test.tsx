// Files in the terminal, two panes shown one at a time behind the From / To switch: the computer picker of the side
// shown is named with the switch's own word, so "To" on the switch and "To: computer" on the picker are one thing.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('the To side: its picker is named "To: computer", never "Right pane"', async () => {
  s = await renderPage({ page: 'files', cols: 80, rows: 24, path: '/files?a=atlas.00a1&ap=%2Fsrv&b=atlas.00a1&side=b' });
  const p = s;
  const pickers = () => queryAllByRole(tree(p), 'button').filter((b) => /: computer$/.test(b.name));
  await p.settle();
  for (let i = 0; i < 40 && pickers().length === 0; i++) { await pause(250); await p.settle(); }
  expect(pickers().map((b) => b.name.replace(/^.* (?=\S+: computer$)/, ''))).toEqual(['To: computer']);
}, 240_000);
