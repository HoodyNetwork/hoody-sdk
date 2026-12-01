// Files in the terminal: a session that may read files but not change them.
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | tokenRead state, a folder listed | a notice band above the listing says the session can read, not change: marked as a notice, never a bare line of muted text |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const all = (ns: readonly SemNode[]): SemNode[] => ns.flatMap((n) => [n, ...all(n.children)]);
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('a read-only session: a notice band says it can read, not change', async () => {
  s = await renderPage({ page: 'files', fx: 'tokenRead', cols: 120, rows: 40, path: '/files?a=atlas.00a1&ap=%2Fsrv' });
  const p = s;
  let frame = await p.settle();
  for (let i = 0; i < 40 && !frame.includes('media'); i++) { await pause(250); frame = await p.settle(); }
  expect(frame).toContain(strings['changes.readOnly']);
  // A band is a notice of its own in the page's structure, holding the sentence (a bare line of text is not).
  const band = all(tree(p)).find((n) => n.role === 'status' && n.name.includes(strings['changes.readOnly']));
  expect(band).toBeDefined();
}, 240_000);
