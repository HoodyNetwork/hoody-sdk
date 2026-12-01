// Terminal DataTable, selectable="pickOne" with onPickConfirm (the web's rule, DataTable.pickone.test.tsx): Space picks
// the row only; Enter picks it and confirms it in one step, as the panel's footer primary would; so does a double click.
// A press on a row's radio or text moves the cursor to that row, so Enter confirms what the press picked, also when the
// parent builds its rows anew on every render. Esc is never the
// table's in a one-of pick: a picker drawer around it closes, also for a table drawn after the drawer opened.
import { expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, Text } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { Button } from '../controls/Button';
import { Drawer } from '../overlays/Drawer';
import { DataTable } from './DataTable';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';

interface Row { id: string; name: string }
const rows: Row[] = [{ id: 'a', name: 'row-a' }, { id: 'b', name: 'row-b' }, { id: 'c', name: 'row-c' }];
const columns: ColumnDef<Row, string>[] = [{ id: 'name', header: 'Name', accessorKey: 'name', meta: { pinned: true, list: 'primary' } }];

function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={router} />;
}
function One({ confirmed, presentation, rebuilt }: { confirmed: string[]; presentation?: 'list'; rebuilt?: boolean }) {
  const [sel, setSel] = useState<Set<string>>(() => new Set());
  // A page that maps its rows on every render hands the table new objects each time.
  const data = rebuilt ? rows.map((r) => ({ ...r })) : rows;
  return (
    <>
      <Text>{`picked:${[...sel].join(',') || '-'}`}</Text>
      <DataTable label="Things" data={data} columns={columns} getRowId={(r) => r.id} selectable="pickOne" selectedIds={sel} onSelectionChange={setSel} onPickConfirm={(r) => confirmed.push(r.id)} {...(presentation ? { presentation } : {})} />
    </>
  );
}
/** A picker drawer as the pages draw one: a pick is kept (an empty set is ignored, a one-of pick never clears), and the
 *  table may be drawn only after the drawer opened (search results, back from a step). */
function InDrawer({ log, late }: { log: string[]; late?: boolean }) {
  const [open, setOpen] = useState(true);
  const [shown, setShown] = useState(!late);
  const [sel, setSel] = useState<Set<string>>(() => new Set(['a']));
  return (
    <Drawer isOpen={open} onOpenChange={(o) => { log.push(`open:${o}`); setOpen(o); }} title="Pick a thing" resizeKey="test-pick" primary={<Button variant="primary" onPress={() => log.push('use')}>Use</Button>}>
      {late ? <Button onPress={() => setShown(true)}>Show rows</Button> : null}
      {shown ? <DataTable label="Things" data={rows} columns={columns} getRowId={(r) => r.id} selectable="pickOne" presentation="list" selectedIds={sel} onSelectionChange={(ids) => { if (ids.size > 0) setSel(ids); }} onPickConfirm={(r) => log.push(`confirm:${r.id}`)} /> : null}
    </Drawer>
  );
}
const focusedName = (t: TestTerm) => focusedNode(semanticsOf(t.renderer as never))?.name ?? '';
async function tabToRow(t: TestTerm) {
  for (let i = 0; i < 12 && !focusedName(t).includes('row-a'); i++) { t.mockInput.pressTab(); await t.settle(); }
  expect(focusedName(t)).toContain('row-a');
}

test('Space only picks; Enter picks and confirms', async () => {
  const confirmed: string[] = [];
  const t = await drawTest(<FocusRoot><Routed><One confirmed={confirmed} /></Routed></FocusRoot>, { width: 60, height: 12 });
  try {
    await t.settle();
    await tabToRow(t);
    t.mockInput.pressKey(' ');
    expect(await t.settle()).toContain('picked:a');
    expect(confirmed).toEqual([]);
    t.mockInput.pressArrow('down');
    await t.settle();
    t.mockInput.pressEnter();
    expect(await t.settle()).toContain('picked:b');
    expect(confirmed).toEqual(['b']);
  } finally { t.renderer.destroy(); }
}, 20_000);

/** The cell of `text`'s radio (the "( )" or "(•)" before it on its line). */
function radioAt(frame: string, text: string): [number, number] {
  const lines = frame.split('\n');
  const y = lines.findIndex((l) => l.includes(text));
  expect(y).toBeGreaterThanOrEqual(0);
  const x = Math.max(lines[y]!.lastIndexOf('( )', lines[y]!.indexOf(text)), lines[y]!.lastIndexOf('(•)', lines[y]!.indexOf(text)));
  expect(x).toBeGreaterThanOrEqual(0);
  return [x + 1, y];
}
/** The first cell of `text` on its line. */
function textAt(frame: string, text: string): [number, number] {
  const lines = frame.split('\n');
  const y = lines.findIndex((l) => l.includes(text));
  expect(y).toBeGreaterThanOrEqual(0);
  return [lines[y]!.indexOf(text) + 1, y];
}

for (const presentation of [undefined, 'list'] as const) {
  for (const rebuilt of [false, true]) {
    for (const where of ['radio', 'text'] as const) {
      const rowsSay = rebuilt ? 'rows built anew on every render' : 'the same rows';
      test(`${presentation ?? 'table'}, ${rowsSay}: a press on another row's ${where} moves the cursor there, so Enter confirms that row`, async () => {
        const confirmed: string[] = [];
        const t = await drawTest(<FocusRoot><Routed><One confirmed={confirmed} rebuilt={rebuilt} {...(presentation ? { presentation } : {})} /></Routed></FocusRoot>, { width: 60, height: 14 });
        try {
          await t.settle();
          await tabToRow(t);
          const f = await t.settle();
          const [x, y] = where === 'radio' ? radioAt(f, 'row-c') : textAt(f, 'row-c');
          await t.mockMouse.click(x, y);
          expect(await t.settle()).toContain('picked:c');
          expect(focusedName(t)).toContain('row-c');
          t.mockInput.pressEnter();
          await t.settle();
          expect(confirmed).toEqual(['c']);
        } finally { t.renderer.destroy(); }
      }, 20_000);
    }
  }

  test(`${presentation ?? 'table'}: a double click on a row picks and confirms it, once`, async () => {
    const confirmed: string[] = [];
    const t = await drawTest(<FocusRoot><Routed><One confirmed={confirmed} {...(presentation ? { presentation } : {})} /></Routed></FocusRoot>, { width: 60, height: 14 });
    try {
      const f = await t.settle();
      const lines = f.split('\n');
      const y = lines.findIndex((l) => l.includes('row-b'));
      const x = lines[y]!.indexOf('row-b') + 1;
      await t.mockMouse.click(x, y);
      expect(await t.settle()).toContain('picked:b');
      expect(confirmed).toEqual([]);
      // Past the double click time: the next two clicks are a double click of their own.
      await new Promise((r) => setTimeout(r, 450));
      await t.mockMouse.doubleClick(x, y);
      await t.settle();
      expect(confirmed).toEqual(['b']);
    } finally { t.renderer.destroy(); }
  }, 20_000);
}

const esc = async (t: TestTerm): Promise<string> => { t.mockInput.pressEscape(); await new Promise((r) => setTimeout(r, 80)); return t.settle(); };

test('Esc on a row of a one-of pick in a drawer closes the drawer; the pick stays', async () => {
  const log: string[] = [];
  const t = await drawTest(<FocusRoot><OverlayHost><Routed><InDrawer log={log} /></Routed></OverlayHost></FocusRoot>, { width: 100, height: 30 });
  try {
    await t.settle();
    for (let i = 0; i < 12 && !focusedName(t).includes('row-'); i++) { t.mockInput.pressTab(); await t.settle(); }
    expect(focusedName(t)).toContain('row-');
    await esc(t);
    expect(log).toEqual(['open:false']);
  } finally { t.renderer.destroy(); }
}, 20_000);

test('Esc in a drawer whose one-of pick table was drawn after it opened closes it, with the focus off the table', async () => {
  const log: string[] = [];
  const t = await drawTest(<FocusRoot><OverlayHost><Routed><InDrawer log={log} late /></Routed></OverlayHost></FocusRoot>, { width: 100, height: 30 });
  try {
    await t.settle();
    for (let i = 0; i < 12 && !focusedName(t).includes('Show rows'); i++) { t.mockInput.pressTab(); await t.settle(); }
    t.mockInput.pressEnter();
    expect(await t.settle()).toContain('row-a');
    // The focus is on the drawer's button, not the table.
    expect(focusedName(t)).not.toContain('row-');
    await esc(t);
    expect(log).toEqual(['open:false']);
  } finally { t.renderer.destroy(); }
}, 20_000);
