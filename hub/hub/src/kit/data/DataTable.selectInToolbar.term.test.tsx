// selectInToolbar in the terminal, as on the web: Select is a toolbar button, the View menu has no
// Select line, and while the bulk bar shows its own Done or Clear is the one way out. A selection the page clears ends
// selecting mode.
import { expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { act, getByRole, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { DataTable } from './DataTable';

const tt = JSON.parse(readFileSync(path.join(import.meta.dir, 'DataTable.strings.en.json'), 'utf8')) as Record<string, string>;
interface Row { id: string; name: string }
function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={router} />;
}
const cols: ColumnDef<Row, any>[] = [{ id: 'name', header: 'Name', accessorKey: 'name', meta: { list: 'primary' } }];
const data: Row[] = [{ id: 'a', name: 'alpha' }, { id: 'b', name: 'bravo' }];

let clearFromPage: () => void = () => undefined;
function Mail() {
  const [sel, setSel] = useState<Set<string>>(new Set());
  clearFromPage = () => setSel(new Set());
  return <DataTable label="Mail" presentation="list" data={data} columns={cols} getRowId={(r) => r.id} selectable selectInToolbar selectedIds={sel} onSelectionChange={setSel} bulkActions={() => <></>} onRowAction={() => undefined} />;
}
async function draw() {
  return await drawTest(<FocusRoot><OverlayHost><Routed><Mail /></Routed></OverlayHost></FocusRoot>, { width: 80, height: 16 });
}
type T = Awaited<ReturnType<typeof draw>>;
const tree = (t: T) => semanticsOf(t.renderer as never);
const buttons = (t: T, name: string) => queryAllByRole(tree(t), 'button' as never, { name: new RegExp(`^${name}`) });

test('Select is a toolbar button; the View menu has no Select line', async () => {
  const t = await draw();
  try {
    let f = await t.settle();
    expect(buttons(t, tt['select.start']!).length, f).toBe(1);
    act(getByRole(tree(t), 'button' as never, { name: /View/ }), 'press');
    f = await t.settle();
    expect(f, f).toContain('Sort by');
    expect(f.split('\n').filter((l) => l.includes(tt['select.start']!)).length, f).toBe(1);
  } finally { t.renderer.destroy(); }
}, 30_000);

test('while the bulk bar shows there is one way out, and a selection the page clears ends the mode', async () => {
  const t = await draw();
  try {
    await t.settle();
    act(getByRole(tree(t), 'button' as never, { name: new RegExp(`^${tt['select.start']!}`) }), 'press');
    let f = await t.settle();
    expect(f, f).toContain('[ ] alpha');
    expect(f, f).toContain('0 selected');
    expect(buttons(t, tt['select.start']!).length, f).toBe(0);
    expect(buttons(t, tt['select.stop']!).length, f).toBe(1);
    act(queryAllByRole(tree(t), 'checkbox' as never)[0]!, 'press');
    f = await t.settle();
    expect(f, f).toContain('1 selected');
    expect(buttons(t, tt['select.stop']!).length, f).toBe(0);
    clearFromPage();
    f = await t.settle();
    expect(f, f).not.toContain('[ ] alpha');
    expect(f, f).not.toContain('selected');
    expect(buttons(t, tt['select.start']!).length, f).toBe(1);
  } finally { t.renderer.destroy(); }
}, 30_000);
