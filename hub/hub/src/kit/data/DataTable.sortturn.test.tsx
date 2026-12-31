// drawn: a press on a real header, and what a cell draws beside a column, are what is asked here.
// A press on a sorted column turns the order round, whatever the column holds and however the list opened. And a second
// line (ColumnMeta.lineOf) is said exactly once: in its column, or under the cell it belongs to.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { createColumnHelper } from '@tanstack/react-table';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useLineColumn } from './cellPlace';
import { DataTable } from './DataTable';
import { useDataView } from './DataTableView';

const nav = vi.hoisted(() => ({ values: {} as Record<string, string | undefined>, draw: () => undefined as void }));
vi.mock('../nav', async (orig) => ({
  ...(await orig<object>()),
  useSearchParam: (key: string) => {
    const [, again] = useState(0);
    nav.draw = () => again((n) => n + 1);
    return [nav.values[key], (v: string | undefined) => { nav.values[key] = v; nav.draw(); }];
  },
}));

afterEach(() => { cleanup(); nav.values = {}; });

interface Row { id: string; name: string; size: number; note: string }
const ROWS: Row[] = [{ id: 'b', name: 'beta', size: 2, note: 'second' }, { id: 'c', name: 'gamma', size: 3, note: 'third' }, { id: 'a', name: 'alpha', size: 1, note: 'first' }];
const col = createColumnHelper<Row>();
const COLUMNS = [
  col.accessor('name', { header: 'Name', meta: { pinned: true } }),
  col.accessor('size', { header: 'Size' }),
];
const order = () => within(screen.getByRole('table')).getAllByText(/^(alpha|beta|gamma)$/).map((e) => e.textContent);
const UP = ['alpha', 'beta', 'gamma'], DOWN = ['gamma', 'beta', 'alpha'];

describe('a press on the sorted column', () => {
  for (const [id, header] of [['name', 'Name'], ['size', 'Size']] as const) {
    for (const desc of [false, true]) {
      it(`${id}, opened ${desc ? 'down' : 'up'}: every press turns it round, none loses the order`, async () => {
        const user = userEvent.setup();
        render(<DataTable label="Things" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} presentation="table" sortParam={false} initialSort={[{ id, desc }]} />);
        const [first, other] = desc ? [DOWN, UP] : [UP, DOWN];
        expect(order()).toEqual(first);
        for (const want of [other, first, other]) {
          await user.click(screen.getByRole('button', { name: new RegExp(header) }));
          expect(order()).toEqual(want);
        }
      });
    }
  }

  it('a list with an order of its own that is no sort: the third press leads back to it', async () => {
    const user = userEvent.setup();
    render(<DataTable label="Things" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} presentation="table" sortParam={false} />);
    const own = ['beta', 'gamma', 'alpha'];
    expect(order()).toEqual(own);
    for (const want of [UP, DOWN, own]) {
      await user.click(screen.getByRole('button', { name: /Name/ }));
      expect(order()).toEqual(want);
    }
  });

  it('a page view that names its opening order (useDataView): numbers opened up turn down, then up', async () => {
    function Page() {
      const view = useDataView<Row>({ rows: ROWS, columns: COLUMNS, getRowId: (r) => r.id, search: false, sort: 'size' });
      return <DataTable label="Things" view={view} columns={COLUMNS} getRowId={(r) => r.id} presentation="table" />;
    }
    const root = createRootRoute({ component: Page });
    const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ['/'] }) });
    const user = userEvent.setup();
    render(<RouterProvider router={router as never} />);
    await screen.findByRole('table');
    expect(order()).toEqual(UP);
    for (const want of [DOWN, UP, DOWN]) {
      await user.click(screen.getByRole('button', { name: /Size/ }));
      await waitFor(() => expect(order()).toEqual(want));
    }
  });

  it('keeps the actions column as wide: the rows of one page do not decide it', async () => {
    // Only alpha has the button "Repair", and one row stands on a page: turned round, alpha leaves the page.
    function Page() {
      const view = useDataView<Row>({ rows: ROWS, columns: COLUMNS, getRowId: (r) => r.id, search: false, sort: 'name', pageSize: 1 });
      return (
        <DataTable
          label="Things" view={view} columns={COLUMNS} getRowId={(r) => r.id} presentation="table"
          actions={(r) => [...(r.id === 'a' ? [{ id: 'fix', label: 'Repair', inline: true as const, onAction: () => undefined }] : []), { id: 'open', label: 'Show details', onAction: () => undefined }]}
        />
      );
    }
    const root = createRootRoute({ component: Page });
    const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ['/'] }) });
    const user = userEvent.setup();
    render(<RouterProvider router={router as never} />);
    await screen.findByRole('table');
    const last = () => Number.parseFloat((document.querySelector('colgroup col:last-child') as HTMLElement).style.width);
    expect(order()).toEqual(['alpha']);
    const wide = last();
    expect(wide).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: /Name/ }));
    await waitFor(() => expect(order()).toEqual(['gamma']));
    expect(last()).toBe(wide);
  });
});

function Name({ row }: { row: Row }) {
  const beside = useLineColumn('note');
  return <span>{row.name}{beside ? null : <small>{row.note}</small>}</span>;
}
const LINED = [
  col.accessor('name', { header: 'Name', meta: { pinned: true, list: 'primary', fitText: (r) => r.name }, cell: ({ row }) => <Name row={row.original} /> }),
  col.accessor('note', { header: 'Note', meta: { lineOf: 'name', size: 'fit' } }),
  col.accessor('size', { header: 'Size' }),
];

describe('a second line with a column of its own', () => {
  it('with room: the words stand in the column, once', () => {
    render(<DataTable label="Things" data={ROWS} columns={LINED} getRowId={(r) => r.id} presentation="table" />);
    expect(screen.getByRole('columnheader', { name: /Note/ })).toBeInTheDocument();
    expect(screen.getAllByText('second')).toHaveLength(1);
    expect(screen.getByText('second').tagName).not.toBe('SMALL');
  });

  it('as a list: under the name, once', () => {
    render(<DataTable label="Things" data={ROWS} columns={LINED} getRowId={(r) => r.id} presentation="list" />);
    expect(screen.getAllByText('second')).toHaveLength(1);
    expect(screen.getByText('second').tagName).toBe('SMALL');
  });

  it('no row has such words: no empty column', () => {
    render(<DataTable label="Things" data={ROWS.map((r) => ({ ...r, note: '' }))} columns={LINED} getRowId={(r) => r.id} presentation="table" />);
    expect(screen.queryByRole('columnheader', { name: /Note/ })).toBeNull();
    expect(screen.getByRole('columnheader', { name: /Size/ })).toBeInTheDocument();
  });
});
