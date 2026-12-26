// DataTable with a view: the bulk bar counts and hands over the picks of every page, a drag takes them all, a row's
// aria-rowindex is its place in the whole result on a later page, a load error (first read or under kept rows) shows
// the error's mapped words and its Details with Try again, and a failed page read leaves no progress bar.
import { createColumnHelper } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { errorInfo } from '@core';
import { DataTable } from './DataTable';
import { type DataView, type DataViewOptions, useDataView } from './DataTableView';
import type { RowDrag } from './drag';

interface Row {
  id: string;
  name: string;
}
const col = createColumnHelper<Row>();
const COLUMNS = [col.accessor('name', { header: 'Name', meta: { pinned: true } })];
const rowsOf = (from: number, n: number): Row[] => Array.from({ length: n }, (_, i) => ({ id: `r${from + i}`, name: `row ${from + i}` }));

const rejection = { status: 404, code: 'NOT_FOUND', message: 'raw server text', traceId: '0f8c1e2d-3b4a-4c5d-8e9f-a1b2c3d4e5f6' };
const failure = errorInfo(rejection, { page: 'computers', now: new Date('2026-11-24T00:00:00Z') });
const MAPPED_404 = 'It no longer exists, or it was moved.';

let view: DataView<Row>;
let setOpts: (o: Partial<DataViewOptions<Row>>) => void = () => undefined;

function Page({ initial, bulk, onRetry, drag }: { initial: Partial<DataViewOptions<Row>>; bulk?: (rows: Row[]) => void; onRetry?: () => void; drag?: RowDrag<Row> }) {
  const [opts, setO] = useState<Partial<DataViewOptions<Row>>>(initial);
  setOpts = setO;
  view = useDataView<Row>({ rows: rowsOf(0, 6), columns: COLUMNS, getRowId: (r) => r.id, search: false, ...opts });
  return (
    <DataTable
      label="Rows"
      columns={COLUMNS}
      view={view}
      presentation="table"
      selectable={bulk || drag ? true : undefined}
      bulkActions={bulk ? (rows) => <button onClick={() => bulk(rows)}>Stop</button> : undefined}
      onRetry={onRetry}
      rowDrag={drag}
    />
  );
}

async function mount(el: () => ReturnType<typeof Page>, path = '/') {
  const router = createRouter({ routeTree: createRootRoute({ component: el }), history: createMemoryHistory({ initialEntries: [path] }) });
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

describe('DataTable: bulk actions over a paged view', () => {
  it('a pick on page 1 and one on page 2: the bulk count and the payload hold both', async () => {
    const bulk = vi.fn();
    await mount(() => <Page initial={{ pageSize: 3 }} bulk={bulk} />);
    await step(() => view.setSelected(new Set(['r0'])));
    await step(() => view.setPage(2));
    expect(view.rows.map((r) => r.id)).toEqual(['r3', 'r4', 'r5']);
    await step(() => view.setSelected(new Set([...view.selected, 'r4'])));
    expect(screen.getByText('2 selected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(bulk).toHaveBeenCalledTimes(1);
    expect((bulk.mock.calls[0]![0] as Row[]).map((r) => r.id).sort()).toEqual(['r0', 'r4']);
  });
});

describe('DataTable: dragging picks of a paged view', () => {
  /** The browser's dragstart on a row (jsdom has no DragEvent with data). */
  const dragRow = (name: string) => {
    const e = new MouseEvent('dragstart', { bubbles: true, cancelable: true });
    Object.defineProperty(e, 'dataTransfer', { value: { setData: () => undefined } });
    act(() => {
      screen.getByText(name).closest('[data-row-id]')!.dispatchEvent(e);
    });
  };

  it('a picked row takes the picks of every page along, in the list\'s order; a row not picked goes alone', async () => {
    const taken: string[][] = [];
    const drag: RowDrag<Row> = { type: 'application/x-hoody-test-row', payload: (rows) => { taken.push(rows.map((r) => r.id)); return null; } };
    await mount(() => <Page initial={{ pageSize: 3 }} drag={drag} />);
    await step(() => view.setSelected(new Set(['r4', 'r0'])));
    await step(() => view.setPage(2));
    expect(view.rows.map((r) => r.id)).toEqual(['r3', 'r4', 'r5']);
    dragRow('row 4');
    expect(taken).toEqual([['r0', 'r4']]);
    dragRow('row 5');
    expect(taken).toEqual([['r0', 'r4'], ['r5']]);
  });
});

describe('DataTable: row indices on a later page', () => {
  it('page 2 at 25 a page: the first data row is aria-rowindex 27 (header row 1, rows 1-25 before it)', async () => {
    await mount(() => <Page initial={{ rows: rowsOf(0, 60), pageSize: 25 }} />, '/?page=2');
    expect(view.page).toBe(2);
    const first = screen.getByText('row 25').closest('tr');
    expect(first).toHaveAttribute('aria-rowindex', '27');
  });
});

describe('DataTable: load errors carry the error facts', () => {
  it('a first read that failed: the mapped sentence, Details and Try again; never the raw text', async () => {
    const retry = vi.fn();
    await mount(() => <Page initial={{ rows: undefined, error: failure, isLoading: false }} onRetry={retry} />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(MAPPED_404);
    expect(within(alert).getByRole('button', { name: 'Details' })).toBeInTheDocument();
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).not.toContain('raw server text');
  });

  it('a refresh that failed under kept rows: the warning band says why, with Details and Try again', async () => {
    const retry = vi.fn();
    await mount(() => <Page initial={{ rows: rowsOf(0, 3) }} onRetry={retry} />);
    await step(() => setOpts({ rows: rowsOf(0, 3), error: failure, isLoading: false }));
    expect(screen.getByText('row 0')).toBeInTheDocument();
    const band = screen.getByRole('alert');
    expect(band).toHaveTextContent('Showing the last answer we got.');
    expect(band).toHaveTextContent(MAPPED_404);
    expect(within(band).getByRole('button', { name: 'Details' })).toBeInTheDocument();
    fireEvent.click(within(band).getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

describe('DataTable: a failed server page read', () => {
  it('keeps the previous rows and Try again, with no progress bar and no Show more', async () => {
    await mount(() => <Page initial={{ rows: rowsOf(0, 3), pageSize: 3, server: { total: 9, isLoading: false } }} onRetry={() => undefined} />);
    await step(() => setOpts({ rows: undefined, pageSize: 3, server: { total: 9, isLoading: true } }));
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    await step(() => setOpts({ rows: undefined, pageSize: 3, server: { total: 9, isLoading: false, error: failure } }));
    expect(screen.getByText('row 0')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(within(screen.getByRole('alert')).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });
});

interface Pair {
  id: string;
  alt: string;
  name: string;
  kind: 'b' | 'a';
}
const pcol = createColumnHelper<Pair>();
const PCOLUMNS = [pcol.accessor('name', { header: 'Name', meta: { pinned: true } })];

function Crossed({ bulk, ownGroups }: { bulk: (rows: Pair[]) => void; ownGroups?: boolean }) {
  // The table's ids and the view's ids cross-match: the table's id of A is the view's id of B.
  const rows: Pair[] = [
    { id: 'x', alt: 'y', name: 'row A', kind: 'b' },
    { id: 'y', alt: 'x', name: 'row B', kind: 'a' },
  ];
  const v = useDataView<Pair>({ rows, columns: PCOLUMNS, getRowId: (r) => r.id, search: false });
  view = v as unknown as DataView<Row>;
  return (
    <DataTable
      label="Pairs"
      columns={PCOLUMNS}
      view={v}
      getRowId={(r) => r.alt}
      presentation="table"
      selectable
      {...(ownGroups ? { groupBy: (r: Pair) => r.kind, groups: [{ id: 'a', label: 'Group a' }, { id: 'b', label: 'Group b' }] } : {})}
      bulkActions={(picked) => <button onClick={() => bulk(picked)}>Stop</button>}
    />
  );
}

describe('DataTable: one row identity with a view', () => {
  it("a table getRowId beside the view's: ticking row A hands over row A, and the view's selectedRows is row A", async () => {
    const bulk = vi.fn();
    await mount(() => <Crossed bulk={bulk} />);
    fireEvent.click(within(screen.getByText('row A').closest('tr')!).getByRole('checkbox'));
    expect(screen.getByText('1 selected')).toBeInTheDocument();
    expect((view.selectedRows as unknown as Pair[]).map((r) => r.name)).toEqual(['row A']);
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect((bulk.mock.calls[0]![0] as Pair[]).map((r) => r.name)).toEqual(['row A']);
  });

  it("the table's own groups order the payload as drawn (group a above group b)", async () => {
    const bulk = vi.fn();
    await mount(() => <Crossed bulk={bulk} ownGroups />);
    fireEvent.click(within(screen.getByText('row A').closest('tr')!).getByRole('checkbox'));
    fireEvent.click(within(screen.getByText('row B').closest('tr')!).getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect((bulk.mock.calls[0]![0] as Pair[]).map((r) => r.name)).toEqual(['row B', 'row A']);
  });
});

describe('DataTable: kept server rows count against the total read with them', () => {
  it('page 2 kept while page 3 loads or fails with no total: row count 61, rows 51-60, the footer says 51-60 of 60', async () => {
    await mount(() => <Page initial={{ rows: rowsOf(50, 10), pageSize: 50, server: { total: 60, isLoading: false } }} />, '/?page=2');
    expect(screen.getByRole('table')).toHaveAttribute('aria-rowcount', '61');
    await step(() => setOpts({ rows: undefined, pageSize: 50, server: { isLoading: true } }));
    expect(screen.getByRole('table')).toHaveAttribute('aria-rowcount', '61');
    expect(screen.getByText('row 59').closest('tr')).toHaveAttribute('aria-rowindex', '61');
    expect(document.body.textContent).toMatch(/51.60 of 60/);
    await step(() => setOpts({ rows: undefined, pageSize: 50, server: { isLoading: false, error: rejection } }));
    expect(screen.getByRole('table')).toHaveAttribute('aria-rowcount', '61');
    expect(screen.getByText('row 59').closest('tr')).toHaveAttribute('aria-rowindex', '61');
  });
});

describe('DataTable: row indices of kept server rows', () => {
  it('page 1 kept while page 2 loads: the last kept row is 51 under a row count of 61, never 101', async () => {
    await mount(() => <Page initial={{ rows: rowsOf(0, 50), pageSize: 50, server: { total: 60, isLoading: false } }} />);
    await step(() => view.setPage(2));
    await step(() => setOpts({ rows: undefined, pageSize: 50, server: { total: 60, isLoading: true } }));
    expect(screen.getByRole('table')).toHaveAttribute('aria-rowcount', '61');
    expect(screen.getByText('row 49').closest('tr')).toHaveAttribute('aria-rowindex', '51');
  });
});
