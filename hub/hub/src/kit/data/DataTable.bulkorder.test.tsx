// DataTable's bulk action over a view: Select all and the payload take only rows the table draws (a row of a group the
// table does not list is never drawn), the payload follows the pages in order and each page's own group order, and a
// pick a filter hides is left out of the action until the filter goes.
import { createColumnHelper } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataTable } from './DataTable';
import { type DataView, useDataView } from './DataTableView';

interface Row { id: string; name: string; kind: 'a' | 'b' | 'z' }
const col = createColumnHelper<Row>();
const COLUMNS = [col.accessor('name', { header: 'Name', meta: { pinned: true } })];
let view: DataView<Row>;

function Grouped({ rows, bulk, pageSize, controlled }: { rows: Row[]; bulk: (r: Row[]) => void; pageSize?: number; controlled?: { ids: Set<string> } }) {
  const v = useDataView<Row>({ rows, columns: COLUMNS, getRowId: (r) => r.id, search: false, ...(pageSize ? { pageSize } : {}), filters: [{ id: 'kind', label: 'Kind', value: (r) => r.kind }] });
  view = v;
  const groupsProps = { groupBy: (r: Row) => r.kind, groups: [{ id: 'a', label: 'Group a' }, { id: 'b', label: 'Group b' }] };
  if (controlled)
    return <DataTable label="Rows" columns={COLUMNS} data={rows} getRowId={(r) => r.id} presentation="table" selectable selectedIds={controlled.ids} onSelectionChange={() => {}} {...(pageSize ? { pageSize } : {})} {...groupsProps} bulkActions={(p) => <button onClick={() => bulk(p)}>Stop</button>} />;
  return <DataTable label="Rows" columns={COLUMNS} view={v} presentation="table" selectable {...groupsProps} bulkActions={(p) => <button onClick={() => bulk(p)}>Stop</button>} />;
}

async function mount(el: () => ReturnType<typeof Grouped>, path = '/') {
  const router = createRouter({ routeTree: createRootRoute({ component: el }), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}
const step = async (fn: () => void) => { await act(async () => { fn(); await Promise.resolve(); }); };
const names = (bulk: ReturnType<typeof vi.fn>, call = 0) => (bulk.mock.calls[call]![0] as Row[]).map((r) => r.name);
afterEach(() => cleanup());

describe('DataTable bulk: rows the table draws', () => {
  it('Select all over every listed group never picks or acts on a row of an unlisted group', async () => {
    const bulk = vi.fn();
    const rows: Row[] = [{ id: 'a1', name: 'alpha', kind: 'a' }, { id: 'z1', name: 'zulu', kind: 'z' }, { id: 'b1', name: 'bravo', kind: 'b' }];
    await mount(() => <Grouped rows={rows} bulk={bulk} />);
    expect(screen.queryByText('zulu')).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: /select all/i }));
    expect(screen.getByText('2 selected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(names(bulk)).toEqual(['alpha', 'bravo']);
  });
});

describe('DataTable bulk: the order the person sees', () => {
  it('one row a page: B on page 1, A on page 2, groups a above b: the payload is B then A', async () => {
    const bulk = vi.fn();
    const rows: Row[] = [{ id: 'b1', name: 'bravo', kind: 'b' }, { id: 'a1', name: 'alpha', kind: 'a' }];
    await mount(() => <Grouped rows={rows} bulk={bulk} pageSize={1} />);
    await step(() => view.setSelected(new Set(['a1', 'b1'])));
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(names(bulk)).toEqual(['bravo', 'alpha']);
  });

  it("a page's own selection: inside one page as drawn under the groups (a above b)", async () => {
    const bulk = vi.fn();
    const rows: Row[] = [{ id: 'b1', name: 'bravo', kind: 'b' }, { id: 'a1', name: 'alpha', kind: 'a' }];
    await mount(() => <Grouped rows={rows} bulk={bulk} controlled={{ ids: new Set(['a1', 'b1']) }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(names(bulk)).toEqual(['alpha', 'bravo']);
  });
});

describe('DataTable bulk: a pick a filter hides', () => {
  it('is left out of the count and the action while hidden, and back in both after the filter goes', async () => {
    const bulk = vi.fn();
    const rows: Row[] = [{ id: 'a1', name: 'alpha', kind: 'a' }, { id: 'b1', name: 'bravo', kind: 'b' }, { id: 'a2', name: 'apex', kind: 'a' }];
    await mount(() => <Grouped rows={rows} bulk={bulk} />);
    for (const n of ['alpha', 'bravo', 'apex']) fireEvent.click(within(screen.getByText(n).closest('tr')!).getByRole('checkbox'));
    await step(() => view.setFilter('kind', { kind: 'single', value: 'a' }));
    expect(screen.getByText('2 selected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(names(bulk, 0)).toEqual(['alpha', 'apex']);
    await step(() => view.setFilter('kind', undefined));
    expect(screen.getByText('3 selected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(names(bulk, 1)).toEqual(['alpha', 'apex', 'bravo']);
  });
});
