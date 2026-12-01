// a list-mode DataTable (not a rail) draws the same frame for the same rows whether they were filtered down
// from a set with a wide status, refreshed with shorter statuses, or opened directly.
import { expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { changedAndFresh } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { DataTable } from './DataTable';
import { ListPaneContext } from '../layouts/pane';

interface Row { id: string; title: string; when: string }
const all: Row[] = [
  { id: 'a', title: 'A notice whose title is long enough to need every cell of the row it sits on', when: 'about 11 months ago' },
  { id: 'b', title: 'Short-time notice with a title that also wants every cell it can get here', when: 'now' },
];
const columns: ColumnDef<Row, any>[] = [
  { id: 'title', header: 'Title', accessorKey: 'title', meta: { pinned: true, list: 'primary' } },
  { id: 'when', header: 'When', accessorKey: 'when', meta: { list: 'status' } },
];
function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={router} />;
}
let setRows: (r: Row[]) => void = () => {};
function Table({ first }: { first: Row[] }) {
  const [rows, set] = useState(first);
  setRows = set;
  return (
    <ListPaneContext.Provider value={{ presentation: 'list' }}>
      <DataTable label="Notices" data={rows} columns={columns} getRowId={(r) => r.id} />
    </ListPaneContext.Provider>
  );
}
const tree = (first: Row[]) => <FocusRoot><Routed><Box width={60} height={12} dir="column"><Table first={first} /></Box></Routed></FocusRoot>;
const size = { width: 60, height: 12 };
const rowOf = (needle: string) => (f: string) => f.split('\n').filter((l) => l.includes(needle)).join('\n');

test('a list row draws its status column the same whether filtered down from a wider status or opened directly', async () => {
  const { changed, fresh } = await changedAndFresh({ size, changed: tree(all), change: () => setRows([all[1]!]), fresh: tree([all[1]!]), pick: rowOf('Short-time') });
  expect(fresh).not.toBe('');
  expect(changed).toBe(fresh);
});

test('the same rows refreshed with a shorter status draw as when opened with the refreshed rows', async () => {
  const refreshed = all.map((r) => ({ ...r, when: 'now' }));
  const { changed, fresh } = await changedAndFresh({ size, changed: tree(all), change: () => setRows(refreshed), fresh: tree(refreshed), pick: rowOf('A notice') });
  expect(fresh).not.toBe('');
  expect(changed).toBe(fresh);
});

test('a row that loses its status no longer holds the column open', async () => {
  const lost = [{ ...all[0]!, when: '' }, all[1]!];
  const { changed, fresh } = await changedAndFresh({ size, changed: tree(all), change: () => setRows(lost), fresh: tree(lost), pick: rowOf('Short-time') });
  expect(fresh).not.toBe('');
  expect(changed).toBe(fresh);
});
