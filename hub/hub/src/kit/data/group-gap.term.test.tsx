// A grouped list gives every top-level group header one blank row above it, not only the first (whose blank is the
// toolbar's): the AI chat list at 120x40 reads as one block per group. A short terminal (24 rows) keeps the rows for
// the list and draws none.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const body = (l: string): string => l.replace(/^.*│/, '').replace(/█/g, '');
const head = /^\s*▌?[▾▸] \S.* · \d+/;

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  const tall = rows >= 30;
  test(`${cols}x${rows}: AI chats: ${tall ? 'a blank row above every group header' : 'no blank row between groups'}`, async () => {
    s = await renderPage({ page: 'ai', cols, rows });
    const sem = await import('../../term/prim/semantics');
    const tree = () => { const r = s!.renderer as unknown as { root: never; stdin: never }; return sem.semanticsOf({ root: r.root, stdin: r.stdin }); };
    let lines = (await s.settle()).split('\n').map(body);
    const headsOf = (): number[] => lines.flatMap((l, i) => (head.test(l) ? [i] : []));
    // A group with many chats pushes the next headers below the screen: the longest open group in view is folded (its
    // header stays), until three headers show at once.
    for (let i = 0; i < 4 && headsOf().length < 3; i++) {
      const open = headsOf().flatMap((at) => { const m = /▾ (\S.*?) · (\d+)/.exec(lines[at]!); return m ? [{ label: m[1]!, count: Number(m[2]) }] : []; });
      const longest = open.sort((a, b) => b.count - a.count)[0];
      if (!longest) break;
      sem.act(sem.getByRole(tree(), 'button', { name: `${longest.label} ${longest.count}` }), 'press');
      lines = (await s.settle()).split('\n').map(body);
    }
    const heads = headsOf();
    expect(heads.length).toBeGreaterThanOrEqual(3);
    for (const i of heads) expect(lines[i - 1]!.trim() === '', `above "${lines[i]!.trim()}"`).toBe(tall);
  }, 180_000);
}
