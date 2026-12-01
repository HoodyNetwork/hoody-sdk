// Terminal DataTable (the web's rules, in the web DataTable tests): the bulk bar counts and hands
// over the view's picks of every page, not only the rows drawn; kept rows under a failed refresh say why (the error's
// mapped sentence) and offer its Details; a pick a filter hides is left out of the bar and its action until the filter
// goes (the web drives the real view: DataTable.bulkorder.test.tsx).
import { expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { errorInfo } from '../../core';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot, Text } from '../../term/prim';
import { DataTable } from './DataTable';

interface Row { id: string; name: string }
const columns: ColumnDef<Row, string>[] = [{ id: 'name', header: 'Name', accessorKey: 'name', meta: { pinned: true, list: 'primary' } }];

function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={router} />;
}
const fakeView = (rows: Row[], extra: Record<string, unknown>) => ({
  rows, matchedRows: rows, rowOffset: 3, hasData: true, isLoading: false, isRefreshing: false, error: undefined, searchable: false, chips: [], q: '', setQ: () => {},
  sort: undefined, setSort: () => {}, matched: 6, total: 6, canShowMore: false, showMore: () => {},
  selected: new Set<string>(), selectedRows: [], setSelected: () => {}, activeId: undefined, open: () => {}, getRowId: (r: Row) => r.id,
  contextKey: 'k', page: 2, pages: 2, pageSize: 3, setPage: () => {},
  ...extra,
});

test('the bulk bar counts and hands over the picks of every page (one on page 1, one on this page)', async () => {
  const page2: Row[] = [{ id: 'r3', name: 'row-3' }, { id: 'r4', name: 'row-4' }, { id: 'r5', name: 'row-5' }];
  const picked: Row[] = [{ id: 'r0', name: 'row-0' }, { id: 'r4', name: 'row-4' }];
  const all: Row[] = [{ id: 'r0', name: 'row-0' }, { id: 'r1', name: 'row-1' }, { id: 'r2', name: 'row-2' }, ...page2];
  const view = fakeView(page2, { selected: new Set(['r0', 'r4']), selectedRows: picked, matchedRows: all });
  const t = await drawTest(
    <FocusRoot><Routed><DataTable label="Things" view={view as never} columns={columns} selectable bulkActions={(rows) => <Text>{`payload:${rows.map((r) => r.id).join('+')}`}</Text>} /></Routed></FocusRoot>,
    { width: 70, height: 14 },
  );
  try {
    const f = await t.settle();
    expect(f, f).toContain('2 selected');
    expect(f, f).toContain('payload:r0+r4');
  } finally { t.renderer.destroy(); }
}, 20_000);

test('kept rows under a failed refresh: the warning, the mapped reason and Details', async () => {
  const failure = errorInfo({ status: 404, code: 'NOT_FOUND', message: 'raw server text' }, { page: 'computers', now: new Date('2026-11-24T00:00:00Z') });
  const rows: Row[] = [{ id: 'r0', name: 'row-0' }];
  const view = fakeView(rows, { error: failure, matched: 1, total: 1, page: 1, pages: 1 });
  const t = await drawTest(<FocusRoot><Routed><DataTable label="Things" view={view as never} columns={columns} onRetry={() => {}} /></Routed></FocusRoot>, { width: 90, height: 14 });
  try {
    const f = await t.settle();
    expect(f, f).toContain('Showing the last answer we got.');
    expect(f, f).toContain('It no longer exists, or it was moved.');
    expect(f, f).toContain('Details');
    expect(f, f).toContain('row-0');
    expect(f, f).not.toContain('raw server text');
  } finally { t.renderer.destroy(); }
}, 20_000);

test('a first read that failed: the table name with the mapped reason, Try again and Details; never the raw text', async () => {
  const failure = errorInfo({ status: 404, code: 'NOT_FOUND', message: 'raw server text' }, { page: 'computers', now: new Date('2026-11-24T00:00:00Z') });
  const t = await drawTest(<FocusRoot><Routed><DataTable label="Things" data={undefined} error={failure} columns={columns} getRowId={(r: Row) => r.id} onRetry={() => {}} /></Routed></FocusRoot>, { width: 90, height: 14 });
  try {
    const f = await t.settle();
    expect(f, f).toMatch(/✗ Things *\n {2}It no longer exists, or it was moved\./);
    expect(f, f).toContain('Try again');
    expect(f, f).toContain('Details');
    expect(f, f).not.toContain('raw server text');
  } finally { t.renderer.destroy(); }
}, 20_000);

// The view leaves a pick its filter hides out of selectedRows while the pick stays in `selected` (it comes back with
// the row). The bar and the action take the view's selectedRows: never a count of the ids, never a row resolved here.
test('a pick a filter hides (still among the ids, not among the view\'s picked rows) is left out of the count and the action', async () => {
  const shown: Row[] = [{ id: 'r3', name: 'row-3' }, { id: 'r4', name: 'row-4' }];
  const hidden: Row = { id: 'r0', name: 'row-0' };
  const draw = (selectedRows: Row[], matchedRows: Row[]) => drawTest(
    <FocusRoot><Routed><DataTable label="Things" view={fakeView(shown, { selected: new Set(['r0', 'r4']), selectedRows, matchedRows, page: 1, pages: 1, rowOffset: 0, matched: matchedRows.length }) as never} columns={columns} selectable bulkActions={(rows) => <Text>{`payload:${rows.map((r) => r.id).join('+')}`}</Text>} /></Routed></FocusRoot>,
    { width: 70, height: 14 },
  );
  // Hidden by the filter: one pick counts and is handed over.
  let t = await draw([shown[1]!], shown);
  try {
    const f = await t.settle();
    expect(f, f).toContain('1 selected');
    expect(f, f).toContain('payload:r4');
    expect(f, f).not.toContain('r0');
  } finally { t.renderer.destroy(); }
  // The filter gone: the view gives the row back, and both picks count again.
  t = await draw([hidden, shown[1]!], [hidden, ...shown]);
  try {
    const f = await t.settle();
    expect(f, f).toContain('2 selected');
    expect(f, f).toContain('payload:r0+r4');
  } finally { t.renderer.destroy(); }
}, 20_000);
