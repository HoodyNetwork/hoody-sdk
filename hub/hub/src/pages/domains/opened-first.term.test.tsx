// An opened domain in a terminal: what it is connected to (its website, DNS, email, Bots) in one row each, then its renewal
// on the same first screen. As cards the four took fifteen rows of 24, and the date it renews and Renew now were under them.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (p: PageSession): SemNode[] => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
};

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: four connections in four rows, each with its state and its link, and the renewal under them`, async () => {
    s = await renderPage({ page: 'domains', path: '/domains/ada.dev', cols, rows });
    const frame = await s.settle();
    const lines = frame.split('\n');
    const cards = [
      [strings['home.point'], 'www.ada.dev points to atlas.', strings['home.change']],
      [strings['home.dns'], 'Published', strings['home.manage']],
      [strings['home.mail'], strings['home.mailHelp'], strings['home.toEmail']],
      [strings['home.bot'], strings['home.botHelp'], strings['home.toBot']],
    ] as const;
    const at = cards.map(([, body]) => lines.findIndex((l) => l.includes(body)));
    expect(at.every((n, i) => n > 0 && n === at[0]! + i), frame).toBe(true);
    cards.forEach(([label, body, link], i) => {
      const l = lines[at[i]!]!;
      expect(l.indexOf(label), l).toBeGreaterThanOrEqual(0);
      expect(l.indexOf(label), l).toBeLessThan(l.indexOf(body));
      // " · " before the link and "›" at its end: it reads as a link without colour.
      expect(l, frame).toContain(`${body} · ${link} ›`);
      expect(queryAllByRole(tree(s!), 'link', { name: `${link} ›` }).length, `${link}\n${frame}`).toBeGreaterThan(0);
    });
    // The values start in one column.
    expect(new Set(cards.map(([, body], i) => lines[at[i]!]!.indexOf(body))).size, frame).toBe(1);
    // An empty row, then the renewal's heading.
    expect(lines[at[3]! + 1]!.replace(/^.*│/, '').replace(/[█▀▄]/g, '').trim(), frame).toBe('');
    expect(lines[at[3]! + 2], frame).toContain(`── ${strings['ov.renewal']}`);
    // Under them, still on this screen: the fact itself, not the header's "Auto-renews <date>".
    expect(lines.findIndex((l, i) => i > at[3]! && l.includes(strings['renew.auto'])), frame).toBeGreaterThan(0);
    expect(s.failures).toEqual([]);
  }, 180_000);
}
