// A list in selecting mode in the terminal has a way out, as on the web: the bar keeps its count and "Done (Esc)"
// with nothing picked, Esc ends the mode, and the View menu closes after "Select" (it did its work) so the keys reach the rows.
import { expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { act, getByRole, queryByRole, semanticsOf } from '../../term/prim/semantics';
import { DataTable } from './DataTable';

interface Row { id: string; name: string }
function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={router} />;
}
const cols: ColumnDef<Row, any>[] = [{ id: 'name', header: 'Name', accessorKey: 'name', meta: { list: 'primary' } }];
const data: Row[] = [{ id: 'a', name: 'alpha' }, { id: 'b', name: 'bravo' }];

function Mail() {
  const [sel, setSel] = useState<Set<string>>(new Set());
  return <DataTable label="Mail" presentation="list" data={data} columns={cols} getRowId={(r) => r.id} selectable selectedIds={sel} onSelectionChange={setSel} bulkActions={() => <></>} onRowAction={() => undefined} />;
}
async function draw() {
  return await drawTest(
    <FocusRoot><OverlayHost><Routed><Mail /></Routed></OverlayHost></FocusRoot>,
    { width: 80, height: 16 });
}
type T = Awaited<ReturnType<typeof draw>>;
const tree = (t: T) => semanticsOf(t.renderer as never);
const press = async (t: T, role: string, name: string | RegExp) => { act(getByRole(tree(t), role as never, { name }), 'press'); return await t.settle(); };

/** Open the View menu and pick "Select" with the keys: Down to it, Enter. */
async function startSelecting(t: T) {
  await press(t, 'button', /View/);
  t.mockInput.pressArrow('down');
  t.mockInput.pressArrow('down');
  await t.settle();
  t.mockInput.pressEnter();
  return await t.settle();
}

test('Select closes the View menu and the bar shows its way out with nothing picked', async () => {
  const t = await draw();
  try {
    await t.settle();
    const f = await startSelecting(t);
    expect(f, f).not.toContain('Select'); // the panel is gone
    expect(f, f).toContain('[ ] alpha');
    expect(f, f).toContain('0 selected');
    expect(f, f).toContain('Done (Esc)');
  } finally { t.renderer.destroy(); }
}, 30_000);

test('Esc ends the selecting mode with nothing picked: the checks and the bar go', async () => {
  const t = await draw();
  try {
    await t.settle();
    await startSelecting(t);
    t.mockInput.pressEscape();
    const f = await t.settle();
    expect(f, f).not.toContain('[ ] alpha');
    expect(f, f).not.toContain('0 selected');
  } finally { t.renderer.destroy(); }
}, 30_000);

test('a row picked by key makes the View item read "Done", and picking it stops at once', async () => {
  const t = await draw();
  try {
    await t.settle();
    t.mockInput.pressKey('x'); // the table has the keys from the start: the first row
    let f = await t.settle();
    expect(f, f).toContain('1 selected');
    await press(t, 'button', /View/);
    t.mockInput.pressArrow('down');
    t.mockInput.pressArrow('down');
    await t.settle();
    t.mockInput.pressEnter();
    f = await t.settle();
    expect(f, f).not.toContain('1 selected');
    expect(f, f).not.toContain('[x] alpha');
    expect(queryByRole(tree(t), 'checkbox', {})).toBeNull();
  } finally { t.renderer.destroy(); }
}, 30_000);
