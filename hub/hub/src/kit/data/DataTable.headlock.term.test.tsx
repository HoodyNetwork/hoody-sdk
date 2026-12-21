// The terminal table's header box ("Select all rows") obeys the Form lock that is shown and takes the rows drawn at
// the press:
// - a Form that locks after the header was drawn freezes the header box too (the header is kept between renders);
// - the listed groups changing with the same rows (A, then B): Select all picks B's rows, never A's hidden ones;
// - two presses before a redraw select all, then clear (the second reads the first's selection).
// The lock a press reads is the committed one (published at commit). The case it guards, a transition that unlocks the
// Form and suspends, is tested on the web (DataTable.locklive.test.tsx): this renderer shows the Suspense fallback for
// a suspended transition instead of keeping the old screen, so there is no locked table left to press.
import { afterEach, expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { act, getByRole, semanticsOf } from '../../term/prim/semantics';
import { FormStateProvider } from '../forms/lock';
import { DataTable } from './DataTable';

interface Row { id: string; name: string; group: string }
const rows: Row[] = Array.from({ length: 6 }, (_, i) => ({ id: `r${i}`, name: `row-${i}`, group: i < 3 ? 'a' : 'b' }));
const columns: ColumnDef<Row, unknown>[] = [{ id: 'name', header: 'Name', accessorKey: 'name', meta: { pinned: true, list: 'primary' } }];

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

function Routed({ children }: { children: ReactNode }) {
  const [r] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={r} />;
}

let lock: (on: boolean) => void = () => {};
let listGroup: (id: 'a' | 'b' | null) => void = () => {};
const changes: string[][] = [];
function Host() {
  const [locked, setLocked] = useState(false);
  const [listed, setListed] = useState<'a' | 'b' | null>(null);
  const [sel, setSel] = useState<Set<string>>(() => new Set(picked0));
  lock = setLocked;
  listGroup = setListed;
  return (
    <FormStateProvider value={{ locked, busy: locked, outcome: null }}>
      <DataTable
        label="Things" data={rows} columns={columns} getRowId={(r: Row) => r.id} selectable selectedIds={sel}
        {...(listed ? { groupBy: (r: Row) => r.group, groups: [{ id: listed, label: `Group ${listed}` }] } : {})}
        onSelectionChange={(s) => { changes.push([...s].sort()); setSel(s); }}
      />
    </FormStateProvider>
  );
}

const selectAll = () => act(getByRole(semanticsOf(t!.renderer as never), 'checkbox', { name: 'Select all rows' }), 'press');
let picked0: string[] = ['r1'];
async function draw(picked: string[] = ['r1']) {
  picked0 = picked;
  changes.length = 0;
  t = await drawTest(<FocusRoot><Routed><Host /></Routed></FocusRoot>, { width: 90, height: 16 });
  await t.settle();
}

test('the header box changes nothing once the Form locks, and selects all again once it unlocks', async () => {
  await draw();
  lock(true);
  await t!.settle();
  selectAll();
  await t!.settle();
  expect(changes).toEqual([]);
  lock(false);
  await t!.settle();
  selectAll();
  await t!.settle();
  expect(changes).toEqual([rows.map((r) => r.id)]);
});

test('the listed groups change with the same rows: Select all picks the rows drawn now, never the hidden ones', async () => {
  // Nothing picked: the header box reads "[ ]" under A and under B alike, so nothing else redraws it.
  await draw([]);
  listGroup('a');
  await t!.settle();
  listGroup('b');
  await t!.settle();
  selectAll();
  await t!.settle();
  expect(changes).toEqual([['r3', 'r4', 'r5']]);
});

test('two presses before a redraw: the first selects all, the second clears what the first selected', async () => {
  await draw();
  selectAll();
  selectAll();
  await t!.settle();
  expect(changes).toEqual([rows.map((r) => r.id), []]);
});
