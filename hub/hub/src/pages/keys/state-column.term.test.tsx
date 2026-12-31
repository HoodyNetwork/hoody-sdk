// The API keys table at 80 columns dropped State (and kept Works in): a paused or expired key looked like any other.
// State is priority 1 now: it gives way last, after Works in.
// Each state is opened by its own address (?state=…): the merged cut opens the list on State = Active once keys
// arrive, and an address that names a State keeps it, so the same three checks hold with or without that default.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { semanticsOf, type SemNode } from '../../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

/** The drawn lines of each table row that names the key. A row is as tall as its name cell (the name, what the key may
 *  do, its address limit) and its other cells stand at its middle, so the state may be on another line than the name:
 *  the row's own box says which lines are its own, and a neighbour's state never counts. */
const rowsOf = (p: PageSession, lines: readonly string[], name: string): string[][] => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  const flat = (ns: readonly SemNode[]): SemNode[] => ns.flatMap((n) => [n, ...flat(n.children)]);
  return flat(semanticsOf({ root: r.root, stdin: r.stdin }))
    .filter((n) => n.role === 'row')
    .map((n) => lines.slice(n.box[1], n.box[1] + n.box[3]))
    .filter((own) => own.some((l) => l.includes(name)));
};

const CASES = [
  { state: 'active', name: 'ci-deploy', word: '● Active' },
  { state: 'paused', name: 'laptop-cli', word: '● Paused' },
  { state: 'expired', name: 'old-build-bot', word: '✗ Expired' },
] as const;

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: every key row shows its state`, async () => {
    for (const c of CASES) {
      s = await renderPage({ page: 'keys', cols, rows, path: `/keys?state=${c.state}` });
      const lines = (await s.settle()).split('\n');
      const line = (word: string) => lines.find((l) => l.includes(word)) ?? '';
      expect(line('Name ↑')).toContain('State');
      const drawn = rowsOf(s, lines, c.name);
      expect(drawn).toHaveLength(1);
      expect(drawn[0]!.join('\n')).toContain(c.word);
      expect(s.failures).toEqual([]);
      s.close();
      s = null;
    }
  }, 240_000);
}
