// A row action that is off keeps its key, as on the web: the table takes it and does nothing. Passed on, a page key of the
// same letter would act on what is open beside the list, not on the row under the cursor.
import { expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot, useKeys } from '../../term/prim';
import { DataTable } from './DataTable';

interface Row { id: string; name: string }
const data: Row[] = [{ id: 'a', name: 'alpha' }, { id: 'b', name: 'bravo' }];
const cols: ColumnDef<Row, any>[] = [{ id: 'name', header: 'Name', accessorKey: 'name', meta: { pinned: true, list: 'primary' } }];

function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={router} />;
}

/** The page's own keys: they see only what the focused table declined. */
function PageKeys({ got }: { got: string[] }) {
  useKeys((k) => { got.push(k.name); return false; });
  return null;
}

test('the key of a row action that is off is taken, runs it when on, and any other key goes on to the page', async () => {
  const ran: string[] = [];
  const page: string[] = [];
  const t = await drawTest(
    <FocusRoot><Routed><PageKeys got={page} /><DataTable
      label="Things"
      data={data}
      columns={cols}
      getRowId={(r) => r.id}
      actions={(r) => [{ id: 'term', label: 'Open terminal', key: 't', isDisabled: r.id === 'a', disabledReason: 'No terminal here', onAction: () => ran.push(r.id) }]}
    /></Routed></FocusRoot>,
    { width: 80, height: 12 },
  );
  await t.settle();
  t.mockInput.pressKey('t');
  await t.settle();
  expect(ran).toEqual([]);
  expect(page).not.toContain('t');
  t.mockInput.pressKey('q');
  await t.settle();
  expect(page).toContain('q');
  t.mockInput.pressArrow('down');
  await t.settle();
  t.mockInput.pressKey('t');
  await t.settle();
  expect(ran).toEqual(['b']);
  expect(page).not.toContain('t');
  t.renderer.destroy();
});
