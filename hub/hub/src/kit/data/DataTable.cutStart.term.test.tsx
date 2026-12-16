// A plain-text column whose meta says `cut: 'start'` keeps its tail when the column is narrower than the text: two long
// names that differ only at their end ("…hostingservices.com", "…hostingservices.net") never read the same. A column
// with no cut rule is still cut at its end.
import { expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { DataTable } from './DataTable';

interface Row { id: string; name: string }
const data: Row[] = [
  { id: 'a', name: 'exampledomainhostingservices.com' },
  { id: 'b', name: 'exampledomainhostingservices.net' },
];
function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={router} />;
}
async function frame(cut: 'start' | undefined): Promise<string> {
  const columns: ColumnDef<Row, any>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name', meta: { width: '120px', pinned: true, ...(cut ? { cut } : {}) } },
    { id: 'note', header: 'Note', accessorFn: () => 'Available', meta: { width: '120px' } },
  ];
  const t = await drawTest(<FocusRoot><Routed><DataTable label="Names" data={data} columns={columns} getRowId={(r) => r.id} /></Routed></FocusRoot>, { width: 40, height: 10 });
  let f = await t.settle();
  for (let i = 0; i < 6; i++) { await new Promise((r) => setTimeout(r, 30)); f = await t.settle(); }
  t.renderer.destroy();
  return f;
}

test("cut: 'start' keeps each name's ending, so the two rows differ", async () => {
  const f = await frame('start');
  expect(f).toMatch(/…[a-z]*\.com/);
  expect(f).toMatch(/…[a-z]*\.net/);
}, 30_000);

test('no cut rule: the cut stays at the end (the two rows may read the same)', async () => {
  const f = await frame(undefined);
  expect(f).not.toMatch(/…[a-z]*\.com/);
  expect(f).toMatch(/exampledom[a-z]*…/);
}, 30_000);
