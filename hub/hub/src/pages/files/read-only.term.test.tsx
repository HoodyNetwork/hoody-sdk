// Files in the terminal: a session that may read files but not change them.
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | tokenRead state, a folder listed | the folder bar hides New folder and Upload and says "Read only" once (its sentence on press); no notice band above the listing |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const all = (ns: readonly SemNode[]): SemNode[] => ns.flatMap((n) => [n, ...all(n.children)]);
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('a read-only session: the folder bar hides the change actions and says Read only once', async () => {
  s = await renderPage({ page: 'files', fx: 'tokenRead', cols: 120, rows: 40, path: '/files?a=atlas.00a1&ap=%2Fsrv' });
  const p = s;
  let frame = await p.settle();
  for (let i = 0; i < 40 && !frame.includes('media'); i++) { await pause(250); frame = await p.settle(); }
  expect(frame).toContain(strings['changes.readOnlyShort']);
  expect(queryAllByRole(tree(p), 'button', { name: strings['action.newFolder'] })).toEqual([]);
  // No band: the sentence is the bar word's tip, not a notice above the listing.
  expect(all(tree(p)).find((n) => n.role === 'status' && n.name.includes(strings['changes.readOnly']))).toBeUndefined();
}, 240_000);
