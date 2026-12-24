// A group note that is plain content is one calm notice: a grey bar on its start side, inset from the rows (the web's
// `.groupNote:not(:has(> [data-band-flush], > [data-group-meta]))`: notice border, calm bar, calm fill), so it never
// reads like one more row. GroupNotes' own notes get no such bar: a note that only states a fact is one quiet line
// (GroupMeta), and one with a tone is a flush Band, its own callout with its mark.
import { expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { DataTable, type TableGroup } from './DataTable';
import { GroupNotes } from './GroupNotes';

interface Row { id: string; name: string; g: string }
function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={router} />;
}
const cols: ColumnDef<Row, any>[] = [{ id: 'name', header: 'Name', accessorKey: 'name', meta: { list: 'primary' } }];
const data: Row[] = [{ id: 'a', name: 'alpha', g: 'one' }, { id: 'b', name: 'bravo', g: 'two' }, { id: 'c', name: 'charlie', g: 'three' }];
const groups: TableGroup[] = [
  { id: 'one', label: 'One', note: 'Plain words about group one.' },
  { id: 'two', label: 'Two', note: <GroupNotes notes={[{ id: 'n', text: 'A fact about group two.' }]} /> },
  { id: 'three', label: 'Three', note: <GroupNotes notes={[{ id: 'w', text: 'A warning about group three.', tone: 'warn' }]} /> },
];
const BAR = /[│┃▏▎▍▌]/;

for (const presentation of ['table', 'list'] as const) {
  test(`${presentation}: a plain group note has a notice bar; a quiet fact and a warning Band have none`, async () => {
    const t = await drawTest(
      <FocusRoot><Routed><DataTable label="Things" presentation={presentation} data={data} columns={cols} getRowId={(r) => r.id} groups={groups} groupBy={(r) => r.g} /></Routed></FocusRoot>,
      { width: 80, height: 24 },
    );
    try {
      await t.settle();
      await new Promise((r) => setTimeout(r, 120));
      const lines = (await t.settle()).split('\n');
      /** What stands before the words on their own line. */
      const before = (words: string) => {
        const line = lines.find((l) => l.includes(words));
        if (line === undefined) throw new Error(`not drawn: ${words}`);
        return line.slice(0, line.indexOf(words));
      };
      expect(before('Plain words')).toMatch(BAR);
      expect(before('A fact about')).toMatch(/^\s*$/);
      expect(before('A warning about')).toMatch(/^\s*!\s+$/);
      expect(lines.findIndex((l) => l.includes('Plain words'))).toBeLessThan(lines.findIndex((l) => l.includes('alpha')));
    } finally { t.renderer.destroy(); }
  }, 30_000);
}
