// the focused soft-disabled [Start] of one row vs the unfocused soft-disabled [Start] of another, after
// Escape dismissed the reason. The focused one must carry a visible cue (an attribute or a different text).
import { expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot, setColourTier } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { act, focusedNode, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { DataTable } from './DataTable';

interface Row { id: string; name: string }
function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={router} />;
}
const cols: ColumnDef<Row, any>[] = [{ id: 'name', header: 'Name', accessorKey: 'name', meta: { list: 'primary' } }];
const data: Row[] = [{ id: 'win11', name: 'win11' }, { id: 'win10', name: 'win10' }];
const WHY = 'KVM is off for this computer.';
const spansOf = (t: { renderer: unknown }) => (t.renderer as { currentRenderBuffer: { getSpanLines(): { spans: { text: string; attributes: number }[] }[] } }).currentRenderBuffer.getSpanLines();
/** The text + attributes of the [Start] on the row naming `row`. */
function startFace(t: { renderer: unknown }, frame: string, row: string): string {
  const lines = frame.split('\n'); const y = lines.findIndex((l) => l.includes(row) && l.includes('Start'));
  return (spansOf(t)[y]?.spans ?? []).filter((s) => s.text.includes('Start') || s.text.includes('[') || s.text.includes(']')).map((s) => `${s.attributes}:${JSON.stringify(s.text)}`).join(' ') + ' | ' + lines[y];
}
for (const tier of ['mono', 'truecolor'] as const) test(`${tier}: a focused soft-disabled row action shows its focus after Escape, and its row keeps a mark`, async () => {
  setColourTier(tier);
  const t = await drawTest(
    <FocusRoot><OverlayHost><Routed><DataTable label="VMs" data={data} columns={cols} getRowId={(r) => r.id}
      actions={(r) => [{ id: 'start', label: `Start ${r.id}`, short: 'Start', inline: true, isDisabled: true, disabledReason: WHY, onAction: () => {} }]} /></Routed></OverlayHost></FocusRoot>,
    { width: 80, height: 16 });
  try {
    await t.settle();
    const tree = () => semanticsOf(t.renderer as never);
    const [first] = queryAllByRole(tree(), 'button', { name: 'Start' });
    act(first!, 'focus');
    let f = await t.settle();
    t.mockInput.pressEscape(); await new Promise((r) => setTimeout(r, 80)); f = await t.settle();
    const focusedName = focusedNode(tree())?.name;
    const a = startFace(t, f, 'win11'), b = startFace(t, f, 'win10');
    expect(focusedName).toBe('Start');
    if (tier === 'mono') expect(a.split(' | ')[0]).not.toBe(b.split(' | ')[0]);
    // The row whose action has the focus keeps the mark column's mark (which row the action acts on); the other has none.
    const rowLine = (name: string) => f.split('\n').find((l) => l.includes(name) && l.includes('Start'))!;
    expect(rowLine('win11').startsWith('▌')).toBe(true);
    expect(rowLine('win10').startsWith('▌')).toBe(false);
  } finally { t.renderer.destroy(); setColourTier('truecolor'); }
});
