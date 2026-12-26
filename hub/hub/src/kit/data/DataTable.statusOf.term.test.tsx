// The web's DataTable.statusOf.test.tsx in cells: a table with no room for its long state becomes list rows with the
// short one, never a table that says no state (Email's addresses at 120 columns).
import { expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { FocusRoot } from '../../term/prim';
import { drawTest } from '../../term/prim/testing';
import { DataTable } from './DataTable';

interface Row { id: string; address: string; kind: string }
function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' }));
  return <RouterProvider router={router} />;
}
const rows: Row[] = [{ id: 'a', address: 'ada@example.test', kind: 'Mailbox' }, { id: 'b', address: 'otter@example.test', kind: 'Throwaway' }];
const columns: ColumnDef<Row, any>[] = [
  { id: 'address', header: 'Address', accessorKey: 'address', meta: { pinned: true, minWidth: 290 } },
  { id: 'kind', header: 'Kind', accessorKey: 'kind', meta: { width: '104px', priority: 1, list: 'meta' } },
  { id: 'state', header: 'State', cell: () => 'Until Oct 29, 2026', meta: { width: '160px', priority: 1, list: false } },
  { id: 'stateShort', cell: () => 'Active', meta: { table: false, list: 'status', statusOf: 'state' } },
];

test('room for the long state: the table says it; no room: list rows with the short one', async () => {
  const t = await drawTest(<FocusRoot><Routed><DataTable label="Addresses" bare data={rows} columns={columns} getRowId={(r) => r.id} /></Routed></FocusRoot>, { width: 100, height: 16 });
  try {
    await t.settle(); await t.settle();
    let f = t.captureCharFrame();
    expect(f.split('Until Oct 29, 2026')).toHaveLength(3);
    expect(f).not.toContain('Active');
    // The address and the kind would still fit side by side here.
    t.resize(62, 16);
    await t.settle(); await t.settle();
    f = t.captureCharFrame();
    expect(f.split('Active')).toHaveLength(3);
    expect(f).not.toContain('Until Oct 29, 2026');
  } finally {
    t.renderer.destroy();
  }
});
