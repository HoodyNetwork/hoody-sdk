// The terminal table's window when rows arrive above the cursor row (a second source answering late, as the Programs
// launch list's "On this computer"): while the parent is short the cursor row stays in view; once there is room, every
// row is drawn and none is left hidden above the window beside free rows, whether or not the person moved the cursor.
import { expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot, Text } from '../../term/prim';
import { DataTable } from './DataTable';
import type { TableGroup } from './DataTableItems';

interface Row { id: string; name: string; src: string }
const columns: ColumnDef<Row, string>[] = [{ id: 'name', header: 'Name', accessorKey: 'name', meta: { pinned: true, list: 'primary' } }];
const groups: TableGroup[] = [{ id: 'here', label: 'On this computer' }, { id: 'ready', label: 'Ready to install' }, { id: 'other', label: 'Other sources' }];
const FIRST: Row[] = [
  { id: 'r1', name: 'app-ready', src: 'ready' },
  { id: 'o1', name: 'app-other-1', src: 'other' }, { id: 'o2', name: 'app-other-2', src: 'other' },
  { id: 'o3', name: 'app-other-3', src: 'other' }, { id: 'o4', name: 'app-other-4', src: 'other' },
];
const LATE: Row[] = [{ id: 'h1', name: 'app-here', src: 'here' }, ...FIRST];
const NAMES = LATE.map((r) => r.name);

function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={router} />;
}

let setRows: (r: Row[]) => void = () => undefined;
let setHeight: (h: number | undefined) => void = () => undefined;
/** The table in a column sized by its content (a drawer's body), with a text after it; `height` caps that column.
 *  Inside the route: the router draws the children it was made with, so the state that changes lives below it. */
function Harness() {
  const [rows, sr] = useState<Row[]>(FIRST);
  const [height, sh] = useState<number | undefined>(6);
  setRows = sr;
  setHeight = sh;
  return (
    <Box dir="column">
      <Box dir="column" {...(height !== undefined ? { height } : {})}>
        <DataTable label="Find apps" data={rows} columns={columns} getRowId={(r) => r.id} groupBy={(r) => r.src} groups={groups} />
      </Box>
      <Text>end of drawer</Text>
    </Box>
  );
}

async function run(steer: boolean): Promise<{ short: string; roomy: string }> {
  const t: TestTerm = await drawTest(<FocusRoot><Routed><Harness /></Routed></FocusRoot>, { width: 60, height: 30 });
  try {
    let f = await t.settle();
    expect(f, f).toMatch(/▌ +app-ready/);
    if (steer) {
      // The person moves down and back: the cursor is on the same row, and they have steered.
      t.mockInput.pressArrow('down');
      await t.settle();
      t.mockInput.pressArrow('up');
      f = await t.settle();
      expect(f, f).toMatch(/▌ +app-ready/);
    }
    // The late source answers while the column is short: its group goes above the cursor row.
    setRows(LATE);
    const short = await t.settle();
    // Then the column has room for every row.
    setHeight(undefined);
    const roomy = await t.settle();
    return { short, roomy };
  } finally { t.renderer.destroy(); }
}

for (const steer of [false, true]) {
  test(`a late group above the cursor row${steer ? ' after the person moved the cursor' : ''}: cursor row kept while short, every row drawn once there is room`, async () => {
    const { short, roomy } = await run(steer);
    expect(short, short).toMatch(/▌ +app-ready/);
    for (const n of NAMES) expect(roomy, roomy).toContain(n);
    expect(roomy, roomy).toMatch(/▌ +app-ready/);
    // No scrollbar: nothing is hidden.
    expect(roomy, roomy).not.toMatch(/[░█]\s*$/m);
  }, 30_000);
}
