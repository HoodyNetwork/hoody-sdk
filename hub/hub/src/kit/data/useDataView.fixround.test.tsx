// useDataView: the selection is discarded by a context switch (coming back revives nothing), a
// numbered server page never offers "Show more" past its pages (a page's own hasMore decides), and a page read that
// failed and settled with no new rows keeps the old rows without a refresh in progress.
import { createColumnHelper } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { type DataView, type DataViewOptions, useDataView } from './DataTableView';

interface Rec {
  id: string;
  name: string;
}
const col = createColumnHelper<Rec>();
const COLUMNS = [col.accessor('name', { header: 'Name' })];
const recs = (from: number, n: number): Rec[] => Array.from({ length: n }, (_, i) => ({ id: `r${from + i}`, name: `rec ${from + i}` }));

let view: DataView<Rec>;
let setContext: (c: string) => void = () => undefined;
let setOpts: (o: Partial<DataViewOptions<Rec>>) => void = () => undefined;

function Probe({ initial }: { initial: Partial<DataViewOptions<Rec>> }) {
  const [context, setC] = useState('folder-a');
  const [opts, setO] = useState<Partial<DataViewOptions<Rec>>>(initial);
  setContext = setC;
  setOpts = setO;
  view = useDataView<Rec>({ rows: recs(0, 3), columns: COLUMNS, getRowId: (r) => r.id, search: false, context, ...opts });
  return null;
}

async function mount(initial: Partial<DataViewOptions<Rec>> = {}, path = '/') {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <Probe initial={initial} /> }),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}
const step = async (fn: () => void) => {
  await act(async () => {
    fn();
    await Promise.resolve();
  });
};

afterEach(() => cleanup());

describe('useDataView: the selection belongs to its context', () => {
  it('a context switch discards the picks: going back to the old context selects nothing', async () => {
    await mount();
    await step(() => view.setSelected(new Set(['r1'])));
    expect([...view.selected]).toEqual(['r1']);
    await step(() => setContext('folder-b'));
    expect(view.selected.size).toBe(0);
    expect(view.selectedRows).toEqual([]);
    // Back to the first folder without picking anything in the second: the old pick does not come back.
    await step(() => setContext('folder-a'));
    expect(view.selected.size).toBe(0);
    expect(view.selectedRows).toEqual([]);
  });
});

describe('useDataView: selectedRows across pages', () => {
  it('holds the picks of every page in the order on screen (the sort), not the order the rows came in', async () => {
    await mount({ rows: recs(0, 6), pageSize: 2, sort: '-name' });
    expect(view.rows.map((r) => r.id)).toEqual(['r5', 'r4']);
    await step(() => view.setSelected(new Set(['r1', 'r5'])));
    expect(view.selectedRows.map((r) => r.id)).toEqual(['r5', 'r1']);
  });
});

describe('useDataView: picks a filter hides', () => {
  it('are left out of selectedRows while hidden and come back with the rows', async () => {
    await mount({ rows: recs(0, 4), filters: [{ id: 'odd', label: 'Odd', value: (r) => (Number(r.id.slice(1)) % 2 ? 'yes' : 'no') }] });
    await step(() => view.setSelected(new Set(['r0', 'r1', 'r3'])));
    await step(() => view.setFilter('odd', { kind: 'single', value: 'yes' }, { keepPage: true }));
    expect(view.selectedRows.map((r) => r.id)).toEqual(['r1', 'r3']);
    await step(() => view.setFilter('odd', undefined, { keepPage: true }));
    expect(view.selectedRows.map((r) => r.id)).toEqual(['r0', 'r1', 'r3']);
  });
});

describe('useDataView: one paging mode', () => {
  it('a server cursor (hasMore) with a page size and a total offers Show more and no numbered pages', async () => {
    await mount({ rows: recs(0, 50), pageSize: 50, server: { total: 120, hasMore: true } });
    expect(view.canShowMore).toBe(true);
    expect(view.pages).toBe(1);
    expect(view.more).toBe(true);
  });
});

describe('useDataView: where the rows on screen start', () => {
  it('kept rows keep their own start while the next page loads or fails; the new answer brings its own', async () => {
    await mount({ rows: recs(0, 50), pageSize: 50, server: { total: 60, isLoading: false } });
    expect(view.rowOffset).toBe(0);
    await step(() => view.setPage(2));
    await step(() => setOpts({ rows: undefined, pageSize: 50, server: { total: 60, isLoading: true } }));
    expect(view.rows).toHaveLength(50);
    expect(view.rowOffset).toBe(0);
    await step(() => setOpts({ rows: undefined, pageSize: 50, server: { total: 60, isLoading: false, error: { status: 500, code: 'INTERNAL' } } }));
    expect(view.rowOffset).toBe(0);
    await step(() => setOpts({ rows: recs(50, 10), pageSize: 50, server: { total: 60, isLoading: false } }));
    expect(view.rowOffset).toBe(50);
  });

  it('client pages start at their slice', async () => {
    await mount({ rows: recs(0, 6), pageSize: 2 }, '/?page=3');
    expect(view.rowOffset).toBe(4);
  });
});

describe('useDataView: numbered server pages', () => {
  it('60 records, 50 a page: page 2 holds 10 rows and offers no Show more; the pager has 2 pages', async () => {
    await mount({ rows: recs(50, 10), pageSize: 50, server: { total: 60 } }, '/?page=2');
    expect(view.page).toBe(2);
    expect(view.pages).toBe(2);
    expect(view.canShowMore).toBe(false);
  });

  it('page 1 of a numbered server list steps with the pager, not Show more', async () => {
    await mount({ rows: recs(0, 50), pageSize: 50, server: { total: 51 } });
    expect(view.pages).toBe(2);
    expect(view.canShowMore).toBe(false);
  });

  it("a page's explicit hasMore decides: false offers nothing, true offers Show more", async () => {
    await mount({ rows: recs(0, 5), more: true, server: { total: 40, hasMore: false } });
    expect(view.canShowMore).toBe(false);
    await step(() => setOpts({ rows: recs(0, 5), more: true, server: { total: 40, hasMore: true } }));
    expect(view.canShowMore).toBe(true);
  });

  it('an accumulating (more) server list without hasMore still grows while its rows are fewer than the total', async () => {
    await mount({ rows: recs(0, 5), more: true, server: { total: 8 } });
    expect(view.canShowMore).toBe(true);
    await step(() => setOpts({ rows: recs(0, 8), more: true, server: { total: 8 } }));
    expect(view.canShowMore).toBe(false);
  });
});

describe('useDataView: a failed page read', () => {
  it('settled with an error and no new rows: the old rows stay, with the error, and nothing is loading', async () => {
    await mount({ rows: recs(0, 3), pageSize: 3, server: { total: 9, isLoading: false } });
    // The next page is read: no rows yet, loading.
    await step(() => setOpts({ rows: undefined, pageSize: 3, server: { total: 9, isLoading: true } }));
    expect(view.isRefreshing).toBe(true);
    // It fails and settles, still without rows.
    const failure = { status: 500, code: 'INTERNAL' };
    await step(() => setOpts({ rows: undefined, pageSize: 3, server: { total: 9, isLoading: false, error: failure } }));
    expect(view.rows.map((r) => r.id)).toEqual(['r0', 'r1', 'r2']);
    expect(view.error).toBe(failure);
    expect(view.isLoading).toBe(false);
    expect(view.isRefreshing).toBe(false);
  });

  it('without a request state from the page, rows still loading stay loading', async () => {
    await mount({ rows: recs(0, 3), server: { total: 3 } });
    await step(() => setOpts({ rows: undefined, server: { total: 3 } }));
    expect(view.isLoading).toBe(true);
    expect(view.isRefreshing).toBe(true);
  });
});

describe('useDataView: the server total kept with the rows on screen', () => {
  it('a read that names no total: matched, total and Show more all count against the kept total', async () => {
    await mount({ rows: recs(0, 10), more: true, server: { total: 60, isLoading: false } });
    expect([view.matched, view.total, view.canShowMore]).toEqual([60, 60, true]);
    // The next read is out and names no total yet: the kept rows and their total stay together.
    await step(() => setOpts({ rows: undefined, more: true, server: { isLoading: true } }));
    expect(view.rows).toHaveLength(10);
    expect([view.matched, view.total, view.canShowMore]).toEqual([60, 60, true]);
    // It fails, still without a total: the same.
    await step(() => setOpts({ rows: undefined, more: true, server: { isLoading: false, error: { status: 500, code: 'INTERNAL' } } }));
    expect([view.matched, view.total, view.canShowMore]).toEqual([60, 60, true]);
  });
});
