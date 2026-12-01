// The toolbar gives a segmented filter the cells its radio row draws: the SegmentedControl's own count (radio, space,
// words, gaps), not a smaller guess. A smaller box always sat under the row's need, so the control folded to its picker
// (`Any ▾`) even where the whole row fits.
import { expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { DataTable } from './DataTable';

interface Row { id: string; name: string }
const rows: Row[] = [{ id: 'a', name: 'alpha' }];
const columns: ColumnDef<Row, any>[] = [{ id: 'name', header: 'Name', accessorKey: 'name', meta: { pinned: true } }];
function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={router} />;
}
const words = ['Coding', 'Writing', 'Research', 'Review', 'Planner'];
const filters = [{ id: 'agent', label: 'Agent', display: 'segmented' as const, value: undefined, onChange: () => {}, options: words.map((w) => ({ value: w.toLowerCase(), label: w })) }];

test('a segmented filter with five options and Any draws its radios where the row fits', async () => {
  for (const width of [100, 120, 160]) {
    const t = await drawTest(<FocusRoot><Routed><DataTable label="Things" data={rows} columns={columns} getRowId={(r) => r.id} filters={filters} /></Routed></FocusRoot>, { width, height: 8 });
    await t.settle();
    const frame = t.captureCharFrame();
    t.renderer.destroy();
    expect(frame).toContain('(•) Any');
    for (const w of words) expect(frame).toContain(`( ) ${w}`);
    expect(frame).not.toContain('Any ▾');
  }
}, 60_000);
