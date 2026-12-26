// The page's questions end the page: one closed row at the bottom edge of the region under a short page, after the content
// (and scrolling with it) on a long one. The same for every layout that takes questions.
import { afterEach, expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import type { ReactNode } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Text } from '../../term/prim';
import { act, getByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { routed } from './termHarness';
import { __resetKeptScroll } from './termScroll';
import { DashboardPage, DetailPage, SettingsPage, TablePage, WizardPage } from './Layouts';
import { ListDetailPage } from './ListDetailPage';
import { DataTable } from '../data/DataTable';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; __resetKeptScroll(); });
const split = (frame: string): string[] => frame.split('\n').map((l) => l.trimEnd());
const lines = async (node: () => ReactNode, w: number, h: number): Promise<string[]> => {
  t = await drawTest(routed(node, '/page').element, { width: w, height: h });
  await t.settle();
  return split(await t.settle());
};
const faq = { items: [{ id: 'a', q: 'First question?', a: 'Yes.' }, { id: 'b', q: 'Last question?', a: 'No.' }] };
const body = (n: number): ReactNode => Array.from({ length: n }, (_, i) => <Text key={i}>{`line ${i + 1}`}</Text>);
const header = { title: 'Things' };
const pages: Record<string, (n: number) => ReactNode> = {
  table: (n) => <TablePage header={header} faq={faq}>{body(n)}</TablePage>,
  detail: (n) => <DetailPage header={header} faq={faq}>{body(n)}</DetailPage>,
  settings: (n) => <SettingsPage header={header} faq={faq} sections={[{ id: 'one', title: 'One', content: <>{body(n)}</> }]} />,
  dashboard: (n) => <DashboardPage header={header} faq={faq}>{body(n)}</DashboardPage>,
  wizard: (n) => <WizardPage header={header} faq={faq} steps={[{ id: 'one', label: 'One' }]} current={0}>{body(n)}</WizardPage>,
  list: (n) => <ListDetailPage storageKey="ql" header={header} faq={faq} list={<>{body(n)}</>} detail={null} />,
};
/** The closed row (a settings menu has an entry of the same name, without the mark). */
const ROW = /▸ Questions {2}2/;

for (const [w, h] of [[80, 30], [320, 90]] as const) {
  for (const [name, page] of Object.entries(pages)) {
    test(`${name} at ${w}x${h}, short: one closed row at the bottom edge, no question shown`, async () => {
      const f = await lines(() => page(3), w, h);
      const content = f.findLastIndex((l) => l.includes('line 3'));
      expect(content).toBeGreaterThanOrEqual(0);
      const at = f.findIndex((l) => ROW.test(l));
      expect(at).toBeGreaterThan(content + 1);
      expect(h - 1 - at).toBeLessThanOrEqual(1);
      expect(f.some((l) => l.includes('question?'))).toBe(false);
    });
    test(`${name} at ${w}x${h}, long: the row follows the content, off the first screen`, async () => {
      const f = await lines(() => page(h * 2), w, h);
      expect(f.some((l) => l.includes('line 1'))).toBe(true);
      expect(f.some((l) => ROW.test(l))).toBe(false);
    });
  }
}

// A table that fills its pane keeps the height of its rows here: its foot stays with them, the free height goes above the
// questions alone.
interface Thing { id: string; name: string }
const columns: ColumnDef<Thing, unknown>[] = [{ id: 'name', header: 'Name', accessorKey: 'name', meta: { pinned: true, list: 'primary' } }];
const loadMore = (n: number): ReactNode => (
  <ListDetailPage storageKey="qm" header={header} faq={faq} detail={null}
    list={<DataTable label="Things" fill data={Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, name: `thing ${i + 1}` }))} columns={columns} getRowId={(r) => r.id} total={n + 5} onLoadMore={() => undefined} />} />
);
for (const [w, h] of [[80, 24], [120, 40]] as const)
  test(`a short filling table at ${w}x${h}: Load more stands right under its last row, the questions at the bottom edge`, async () => {
    const f = await lines(() => loadMore(3), w, h);
    const last = f.findIndex((l) => l.includes('thing 3'));
    const more = f.findIndex((l) => l.includes('Load more'));
    expect(last).toBeGreaterThan(0);
    expect(more).toBeGreaterThan(last);
    expect(more - last).toBeLessThanOrEqual(2);
    expect(h - 1 - f.findIndex((l) => ROW.test(l))).toBeLessThanOrEqual(1);
  });
test('a long filling table: its rows, then Load more, then the questions, all in the page\'s own scroll', async () => {
  const f = await lines(() => loadMore(60), 80, 24);
  expect(f.join('\n')).toMatch(/thing 1(?!\d)/);
  expect(f.some((l) => l.includes('Load more') || ROW.test(l))).toBe(false);
});

test('opened at the bottom edge, the questions come into view under their row', async () => {
  // Content as tall as the page leaves no free rows: the opened questions lie below the screen until the page scrolls.
  await lines(() => pages.table!(24), 80, 30);
  t!.mockInput.pressKey('END');
  await t!.settle();
  act(getByRole(semanticsOf(t!.renderer as unknown as SemRoot), 'button', { name: 'Questions' }), 'press');
  await t!.settle();
  // The page scrolls once the opened list is laid out, one drawing after it.
  let f = '';
  for (let i = 0; i < 20 && !f.includes('Last question?'); i++) {
    await new Promise((r) => setTimeout(r, 20));
    f = split(await t!.settle()).join('\n');
  }
  expect(f).toContain('▾ Questions  2');
  expect(f).toContain('Last question?');
});
