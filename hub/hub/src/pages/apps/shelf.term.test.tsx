// The Apps page in a terminal: every view of it draws its own words, none of them the "not in a terminal" stand-in.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { semanticsOf, type SemNode } from '../../term/prim/semantics';
import { ops } from './parts/ops';

let s: PageSession | null = null;
beforeEach(() => ops.reset());
afterEach(() => { s?.close(); s = null; ops.reset(); });

const names = (ns: readonly SemNode[]): string[] => ns.flatMap((n) => [n.name ?? '', ...names(n.children)]);
const said = (): string => { const r = s!.renderer as unknown as { root: never; stdin: never }; return names(semanticsOf({ root: r.root, stdin: r.stdin })).join('\n'); };

test.each([
  ['/apps', 'JupyterLab'],
  ['/apps?app=vscodium', 'VSCodium'],
  ['/apps?app=opened', 'btop'],
] as const)('%s draws', async (path, word) => {
  s = await renderPage({ page: 'apps', path, cols: 120, rows: 40 });
  for (let i = 0; i < 12 && !said().includes(word); i++) await s.settle();
  expect(s.placeholders.unsupported).toEqual([]);
  expect(said()).toContain(word);
}, 60_000);
