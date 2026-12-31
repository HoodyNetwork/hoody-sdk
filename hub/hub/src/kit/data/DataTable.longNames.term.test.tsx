// Long names in a terminal table, at 80 and at 120 columns, and in a narrow side list.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | In a list the long name is cut; the time beside it and the state stay whole on its line | 'a list …' |
// | 2 | In a table every cell starts on the line of the row's name, also when the first cell has a second line | 'a table …' |
// | 3 | In a side list the state stays whole beside a cut name; a long state takes half the row at most, so the name stays | 'a side list …' |
import { expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot, Text } from '../../term/prim';
import { DataTable } from './DataTable';
import { ListPaneContext } from '../layouts/pane';

interface Row { id: string; name: string; note: string; when: string; state: string }
function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://hub.term' }));
  return <RouterProvider router={router} />;
}
const LONG = ' with a name that goes on and on until no line of any terminal could ever hold all of its many words, whatever the width of the window';
const data: Row[] = [
  { id: 'a', name: `atlas${LONG}`, note: 'first note', when: '9:41', state: 'Running' },
  { id: 'b', name: `borealis${LONG}`, note: 'second note', when: 'Yesterday', state: 'Stopped' },
];
async function draw(node: ReactNode, width: number): Promise<string[]> {
  const t = await drawTest(<FocusRoot><Routed>{node}</Routed></FocusRoot>, { width, height: 16 });
  try {
    let f = await t.settle();
    for (let i = 0; i < 6; i++) { await new Promise((r) => setTimeout(r, 30)); f = await t.settle(); }
    return f.split('\n').map((l) => l.trimEnd());
  } finally {
    t.renderer.destroy();
  }
}

const listColumns: ColumnDef<Row, any>[] = [
  { id: 'name', header: 'Name', accessorKey: 'name', meta: { list: 'primary' } },
  { id: 'note', header: 'Note', accessorKey: 'note', meta: { list: 'meta' } },
  { id: 'when', header: 'When', accessorKey: 'when', meta: { list: 'tail' }, cell: (c) => <span>{c.getValue()}</span> },
  { id: 'state', header: 'State', accessorKey: 'state', meta: { list: 'status' } },
];
const tableColumns: ColumnDef<Row, any>[] = [
  { id: 'name', header: 'Name', meta: { pinned: true }, cell: (c) => <Box dir="column"><Text truncate>{c.row.original.name}</Text><Text>{c.row.original.note}</Text></Box> },
  { id: 'when', header: 'When', accessorKey: 'when', meta: { width: '120px' } },
  { id: 'state', header: 'State', accessorKey: 'state', meta: { width: '120px' } },
];

for (const width of [80, 120]) {
  test(`a list at ${width} columns: the long name is cut, its time and its state stay whole`, async () => {
    const lines = await draw(<DataTable label="Things" data={data} columns={listColumns} getRowId={(r) => r.id} presentation="list" search={false} />, width);
    expect(lines.find((l) => l.includes('atlas'))).toMatch(/atlas with a name.*…\s+9:41\s+Running/);
    expect(lines.find((l) => l.includes('borealis'))).toMatch(/borealis with a name.*…\s+Yesterday\s+Stopped/);
  }, 30_000);

  test(`a table at ${width} columns: the other cells stand on the line of the name, not on that of its note`, async () => {
    const lines = await draw(<DataTable label="Things" presentation="table" bare data={data} columns={tableColumns} getRowId={(r) => r.id} />, width);
    const at = lines.findIndex((l) => l.includes('atlas'));
    expect(lines[at]).toMatch(/atlas.*9:41\s+Running/);
    expect(lines[at + 1]).toContain('first note');
    expect(lines[at + 1]).not.toMatch(/9:41|Running/);
    expect(lines[at + 2]).toMatch(/borealis.*Yesterday\s+Stopped/);
  }, 30_000);
}

for (const width of [24, 34]) {
  test(`a side list of ${width} cells: the state stays whole; a long state never takes the name off its row`, async () => {
    const rows: Row[] = [data[0]!, { ...data[1]!, state: 'Waiting for an answer or an approval' }];
    const lines = await draw(
      <ListPaneContext.Provider value={{ presentation: 'list', rail: true, flush: true }}>
        <DataTable label="Things" data={rows} columns={listColumns.filter((c) => c.id !== 'when')} getRowId={(r) => r.id} search={false} />
      </ListPaneContext.Provider>, width);
    expect(lines.find((l) => l.includes('atlas'))).toMatch(/atlas .*…\s+Running/);
    expect(lines.find((l) => l.includes('bore'))).toMatch(/bore.*…\s+Waiting.*…/);
  }, 30_000);
}
