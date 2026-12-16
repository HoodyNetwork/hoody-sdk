// The terminal DataTable draws `emptySpec` as the web one does: the spec's title, body and action, not the kit's
// "Nothing here yet".
import { expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { drawTest } from '../../term/prim/testing';
import { DataTable } from './DataTable';

interface Row { id: string; name: string }
function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={router} />;
}
const cols: ColumnDef<Row, string>[] = [{ id: 'name', header: 'Name', accessorKey: 'name', meta: { list: 'primary' } }];

test('an empty table with emptySpec shows the spec, with its action', async () => {
  const t = await drawTest(
    <Routed><DataTable label="Things" data={[]} columns={cols} getRowId={(r) => r.id} emptySpec={{ title: 'Nothing in Spam', body: 'Spam lands here.', action: { id: 'inbox', label: 'Open Inbox', onPress: () => {} } }} /></Routed>,
    { width: 80, height: 14 },
  );
  try {
    await t.settle();
    await new Promise((r) => setTimeout(r, 120));
    const out = await t.settle();
    expect(out).toContain('Nothing in Spam');
    expect(out).toContain('Spam lands here.');
    expect(out).toContain('Open Inbox');
    expect(out).not.toContain('Nothing here yet');
  } finally { t.renderer.destroy(); }
}, 30_000);
