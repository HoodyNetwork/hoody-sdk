// A name cell with tags after the name (the agent picker: "Work on this computer  Default  Current") in a table whose
// last column is a fixed-px one that holds cells its words never use: the name takes those cells and its tags show,
// rather than the last tag giving way while the Model column keeps spare cells.
import { expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { DataTable } from './DataTable';
import { Tag } from './Display';

interface Row { id: string; name: string; can: string; what: string; model: string; isDefault?: boolean; current?: boolean }
const rows: Row[] = [
  { id: 'general', name: 'Work on this computer', can: 'Can act', what: 'The everyday working agent', model: '', isDefault: true, current: true },
  { id: 'reviewer', name: 'reviewer', can: 'Can act', what: 'Reviews a change before it ships to anyone', model: '' },
  { id: 'shop', name: 'shop-support', can: 'Chat only', what: 'Answers shop questions', model: '' },
];
const columns: ColumnDef<Row, any>[] = [
  { id: 'name', header: 'Agent', accessorKey: 'name', meta: { pinned: true, list: 'primary' },
    cell: (c) => { const r = c.row.original; return <>{r.name}{r.isDefault ? <> <Tag>Default</Tag></> : null}{r.current ? <> <Tag tone="accent">Current</Tag></> : null}</>; } },
  { id: 'can', header: 'What it can do', meta: { width: '170px', priority: 1, list: 'status' }, cell: (c) => <Tag>{c.row.original.can}</Tag> },
  { id: 'what', header: 'What it is for', accessorKey: 'what', enableSorting: false, meta: { priority: 2, list: 'meta' } },
  { id: 'model', header: 'Model', accessorKey: 'model', meta: { width: '190px', priority: 3, list: false }, cell: (c) => c.getValue() || "The chat's model" },
];
function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={router} />;
}

test('the current agent row shows both its tags at 92 cells', async () => {
  for (const w of [92, 100]) {
    const t = await drawTest(<FocusRoot><Routed><Box width={w} dir="column"><DataTable label="Agents" data={rows} columns={columns} getRowId={(r) => r.id} /></Box></Routed></FocusRoot>, { width: w, height: 10 });
    const f = await t.settle();
    t.renderer.destroy();

    const line = f.split('\n').find((l) => l.includes('Work on'))!;
    expect(line).toContain('Default');
    expect(line).toContain('Current');
  }
}, 60_000);

// A row whose name is longer than the tagged row's name and its tags together, drawn with no tags: the column's widest
// cell is that plain name, which can be cut with its "…", and the tagged row still needs its own cells whole.
test('a longer untagged name does not hide the current agent row\'s tags', async () => {
  const long = [...rows, { id: 'long', name: 'An agent whose name runs on for fifty cells or so', can: 'Chat only', what: 'Long', model: '' }];
  for (const w of [92, 100]) {
    const t = await drawTest(<FocusRoot><Routed><Box width={w} dir="column"><DataTable label="Agents" data={long} columns={columns} getRowId={(r) => r.id} /></Box></Routed></FocusRoot>, { width: w, height: 12 });
    const f = await t.settle();
    t.renderer.destroy();
    const line = f.split('\n').find((l) => l.includes('Work on'))!;
    expect(line).toContain('Default');
    expect(line).toContain('Current');
  }
}, 60_000);
