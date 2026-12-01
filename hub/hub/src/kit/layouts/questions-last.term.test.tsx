// The page's questions follow its content after one blank row, on a short page as on a long one (where they scroll
// with it): they are never pushed to the bottom of the pane across a band of empty rows.
import { afterEach, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Text } from '../../term/prim';
import { routed } from './termHarness';
import { __resetKeptScroll } from './termScroll';
import { DashboardPage, DetailPage, TablePage } from './Layouts';
import { ListDetailPage } from './ListDetailPage';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; __resetKeptScroll(); });
const lines = async (node: () => ReactNode, w: number, h: number): Promise<string[]> => {
  t = await drawTest(routed(node, '/page').element, { width: w, height: h });
  return (await t.settle()).split('\n').map((l) => l.trimEnd());
};
const faq = { items: [{ id: 'a', q: 'First question?', a: 'Yes.' }, { id: 'b', q: 'Last question?', a: 'No.' }] };
const body = (n: number): ReactNode => Array.from({ length: n }, (_, i) => <Text key={i}>{`line ${i + 1}`}</Text>);
const header = { title: 'Things' };
const pages: Record<string, (n: number) => ReactNode> = {
  table: (n) => <TablePage header={header} faq={faq}>{body(n)}</TablePage>,
  detail: (n) => <DetailPage header={header} faq={faq}>{body(n)}</DetailPage>,
  dashboard: (n) => <DashboardPage header={header} faq={faq}>{body(n)}</DashboardPage>,
  list: (n) => <ListDetailPage storageKey="ql" header={header} faq={faq} list={<>{body(n)}</>} detail={null} />,
};

for (const [w, h] of [[80, 24], [320, 90]] as const) {
  for (const [name, page] of Object.entries(pages)) {
    test(`${name} at ${w}x${h}, short: the questions follow the content, never pushed to the last row`, async () => {
      const f = await lines(() => page(3), w, h);
      const content = f.findLastIndex((l) => l.includes('line 3'));
      expect(content).toBeGreaterThanOrEqual(0);
      const last = f.findLastIndex((l) => l.trim() !== '');
      expect(f[last]).toContain('Last question?');
      // No band of free rows between the content and the questions: they start within a few rows of it (a card's
      // bottom border, one blank row, a dashboard's row gap).
      const at = f.findIndex((l) => l.includes('Questions'));
      expect(at).toBeGreaterThan(content);
      expect(at - content).toBeLessThanOrEqual(4);
      // The free rows are under the questions.
      if (h >= 40) expect(h - 1 - last).toBeGreaterThan(4);
    });
    test(`${name} at ${w}x${h}, long: the questions follow the content, off the first screen`, async () => {
      const f = await lines(() => page(h * 2), w, h);
      expect(f.some((l) => l.includes('line 1'))).toBe(true);
      expect(f.some((l) => l.includes('Questions'))).toBe(false);
      expect(f.some((l) => l.includes('Last question?'))).toBe(false);
    });
  }
}
