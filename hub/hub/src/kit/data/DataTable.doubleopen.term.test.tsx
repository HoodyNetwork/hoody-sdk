// Terminal: a double click on the row under the cursor opens it once. The first click opens it; the second lands on what
// came up there (the next folder's row, or the strip beside a drawer) and opens and closes nothing. A later click acts as ever.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, Text } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { withArrival } from '../../term/prim/arrival';
import { Drawer } from '../overlays/Drawer';
import { DataTable } from './DataTable';

interface Row { id: string }
const columns: ColumnDef<Row, any>[] = [{ id: 'name', header: 'Name', accessorKey: 'id', meta: { pinned: true, list: 'primary' } }];

function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' }));
  return <RouterProvider router={router} />;
}
const draw = (node: ReactNode): Promise<TestTerm> => drawTest(<FocusRoot><OverlayHost><Routed>{node}</Routed></OverlayHost></FocusRoot>, { width: 120, height: 24 });

// The time between two clicks is the test's own, never the host's.
let now = 1_000_000;
let back = () => {};
beforeEach(() => { now += 60_000; back = withArrival(300, () => now); });
afterEach(() => back());

async function click(t: TestTerm, text: string, after: number): Promise<void> {
  now += after;
  const y = t.captureCharFrame().split('\n').findIndex((l) => l.includes(text));
  expect(y).toBeGreaterThan(-1);
  await t.mockMouse.click(4, y);
  await t.settle();
}

test('a double click on the cursor row opens one folder, a third click after a pause the next', async () => {
  const opened: string[] = [];
  function Folders() {
    const [at, setAt] = useState('');
    return <DataTable label="Files" data={[{ id: `${at}/x` }, { id: `${at}/y` }]} columns={columns} getRowId={(r) => r.id} onRowAction={(r) => { opened.push(r.id); setAt(r.id); }} />;
  }
  const t = await draw(<Folders />);
  // The table holds the focus and the cursor stands on its first row: the first click opens it.
  await click(t, '/x', 0);
  expect(opened).toEqual(['/x']);
  await click(t, '/x/x', 150);
  expect(opened).toEqual(['/x']);
  await click(t, '/x/x', 2_000);
  expect(opened).toEqual(['/x', '/x/x']);
  t.renderer.destroy();
});

test('a drawer opened by the first click stays open on the second, and closes on a later click beside it', async () => {
  const log: string[] = [];
  function Page() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <DataTable label="Files" data={[{ id: 'notes' }, { id: 'report' }]} columns={columns} getRowId={(r) => r.id} onRowAction={() => { log.push('open'); setOpen(true); }} />
        <Drawer isOpen={open} onOpenChange={(o) => { log.push(`drawer:${o}`); setOpen(o); }} title="Preview" resizeKey="t-double"><Text>Body line</Text></Drawer>
      </>
    );
  }
  const t = await draw(<Page />);
  await click(t, 'notes', 0);
  expect(log).toEqual(['open']);
  await click(t, 'notes', 150);
  expect(log).toEqual(['open']);
  expect(t.captureCharFrame()).toContain('Body line');
  await click(t, 'notes', 2_000);
  expect(log).toEqual(['open', 'drawer:false']);
  t.renderer.destroy();
});
