// Vitest: a table with row actions plans the same layout empty and filled. The row menu's column is reserved
// from the rows' actions, so with no rows (an empty box of a required filter) the plan once had more room and flipped a phone
// from the two-line list to the wide table: a bare column header over the empty state.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { DataTable } from './DataTable';
import { useDataView } from './DataTableView';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

interface Row {
  id: string;
  sender: string;
  matches: number;
}
const col = createColumnHelper<Row>();
const COLUMNS = [
  col.accessor('sender', { header: 'Sender', meta: { pinned: true, list: 'primary', width: '220px' } }),
  col.accessor('matches', { header: 'Matches', meta: { width: '120px' } }),
];
const ROWS: Row[] = [{ id: 'a', sender: 'a@example.test', matches: 2 }];

type Cb = (entries: { target: Element; contentRect: { width: number } }[]) => void;
const observers: { cb: Cb; el?: Element }[] = [];
beforeEach(() => {
  observers.length = 0;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    private o: { cb: Cb; el?: Element };
    constructor(cb: Cb) {
      this.o = { cb };
      observers.push(this.o);
    }
    observe(el: Element) {
      this.o.el = el;
    }
    unobserve() {}
    disconnect() {
      this.o.el = undefined;
    }
  };
});
afterEach(() => cleanup());

function width(w: number) {
  act(() => {
    for (const o of observers) if (o.el) o.cb([{ target: o.el, contentRect: { width: w } }]);
  });
}
const heads = () => document.querySelectorAll('thead th').length;
const actions = () => [{ id: 'remove', label: 'Remove', onAction: () => undefined }];

/** A Senders-like table: a required scope filter, so an empty result keeps its table frame and its toolbar. */
function Harness({ rows, withActions = true }: { rows: Row[]; withActions?: boolean }) {
  const view = useDataView<Row>({
    rows,
    columns: COLUMNS,
    getRowId: (r) => r.id,
    filters: [{ id: 'mb', label: 'Mailbox', apply: false, required: true, defaultValue: 'x', value: () => '', options: [{ value: 'x', label: 'x' }] }],
  });
  return <DataTable label="Senders" columns={COLUMNS} view={view} {...(withActions ? { actions } : {})} />;
}
const listMode = () => (document.querySelector('thead')?.className ?? '').includes('srOnlyHead');

async function mount(rows: Row[], withActions = true) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Harness rows={rows} withActions={withActions} /> }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

describe('DataTable: empty and filled pick the same layout', () => {
  it('a phone-width table with row actions and no rows draws no column header, as it draws none with rows', async () => {
    await mount(ROWS);
    width(356);
    expect(listMode()).toBe(true);
    cleanup();
    observers.length = 0;
    await mount([]);
    width(356);
    expect(document.querySelector('thead')).not.toBeNull();
    expect(listMode()).toBe(true);
  });

  it('a table with no row actions keeps its own plan: at the same width it is still the wide table', async () => {
    await mount([], false);
    width(356);
    expect(document.querySelector('thead')).not.toBeNull();
    expect(heads()).toBeGreaterThan(1);
  });

  it('a wide table with no rows keeps its header for screen readers only: no sort arrow over an empty state', async () => {
    await mount(ROWS);
    width(1100);
    expect(listMode()).toBe(false);
    cleanup();
    observers.length = 0;
    await mount([]);
    width(1100);
    expect(heads()).toBeGreaterThan(1);
    expect(listMode()).toBe(true);
  });
});
