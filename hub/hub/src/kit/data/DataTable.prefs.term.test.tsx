// Terminal DataTable preferences through the table itself: a column hidden in the View menu is written over a broken
// stored entry and stays hidden after a remount, and that same write keeps the web's density beside it.
import { afterEach, expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, useState, type ReactNode } from 'react';
import { hostEnv } from '../../core/host-env';
import { beginTermSession, type TermSession } from '../../term/env/session';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { DataTable } from './DataTable';

interface Row { id: string; name: string; ram: string }
const rows: Row[] = [{ id: 'a', name: 'row-a', ram: 'ram-8g' }];
const columns: ColumnDef<Row, string>[] = [
  { id: 'name', header: 'Name', accessorKey: 'name', meta: { pinned: true } },
  { id: 'ram', header: 'RAM', accessorKey: 'ram' },
];
const KEY = 'hub.v3.table.prefs-term-test';
// The terminal's storage lives in its session (one memory store per session, kept across remounts inside it).
let session: TermSession | null = null;
const store = () => {
  session ??= beginTermSession({});
  return hostEnv().local!;
};
afterEach(() => { session?.end(); session = null; });

function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={router} />;
}
const draw = () => drawTest(<FocusRoot><Routed><DataTable label="Things" data={rows} columns={columns} getRowId={(r) => r.id} storageKey="prefs-term-test" presentation="table" /></Routed></FocusRoot>, { width: 60, height: 10 });

test('a broken stored entry is replaced by the table write', async () => {
  store().setItem(KEY, '{not json');
  const t = await draw();
  try {
    await t.settle();
    const saved = JSON.parse(store().getItem(KEY) ?? 'null') as { hidden?: string[] } | null;
    expect(saved).not.toBeNull();
    expect(saved?.hidden).toEqual([]);
  } finally { t.renderer.destroy(); }
}, 20_000);

test("a hidden column survives a remount and the web's density stays beside it", async () => {
  store().setItem(KEY, JSON.stringify({ density: 'compact', hidden: ['ram'], grouped: 'not a boolean' }));
  for (let i = 0; i < 2; i++) {
    const t = await draw();
    try {
      const f = await t.settle();
      expect(f, f).toContain('row-a');
      expect(f, f).not.toContain('ram-8g');
    } finally { t.renderer.destroy(); }
    const saved = JSON.parse(store().getItem(KEY) ?? 'null') as Record<string, unknown>;
    expect(saved.density).toBe('compact');
    expect(saved.hidden).toEqual(['ram']);
    expect('grouped' in saved).toBe(false);
  }
}, 30_000);

/** Opens the View menu and presses RAM's checkbox line under Columns (never the Sort by entry or the header). */
async function hideRam(t: Awaited<ReturnType<typeof draw>>): Promise<string> {
  let f = await t.settle();
  let lines = f.split('\n');
  const y = lines.findIndex((l) => l.includes('View'));
  expect(y, f).toBeGreaterThanOrEqual(0);
  await t.mockMouse.click(lines[y]!.indexOf('View'), y);
  f = await t.settle();
  lines = f.split('\n');
  const m = lines.findIndex((l) => l.includes('[x] RAM'));
  expect(m, f).toBeGreaterThan(y);
  await t.mockMouse.click(lines[m]!.indexOf('[x] RAM'), m);
  await t.settle();
  t.mockInput.pressEscape();
  return t.settle();
}

test('a column hidden in the View menu over a broken entry is written and stays hidden after a remount', async () => {
  store().setItem(KEY, '{not json');
  const t = await draw();
  try {
    expect(await t.settle()).toContain('ram-8g');
    expect(await hideRam(t)).not.toContain('ram-8g');
  } finally { t.renderer.destroy(); }
  expect((JSON.parse(store().getItem(KEY) ?? 'null') as { hidden?: string[] }).hidden).toEqual(['ram']);
  const again = await draw();
  try {
    const f = await again.settle();
    expect(f, f).toContain('row-a');
    expect(f, f).not.toContain('ram-8g');
  } finally { again.renderer.destroy(); }
}, 30_000);

test("hiding a column in the View menu keeps the web's density in the same entry", async () => {
  store().setItem(KEY, JSON.stringify({ density: 'compact' }));
  const t = await draw();
  try { await hideRam(t); } finally { t.renderer.destroy(); }
  const saved = JSON.parse(store().getItem(KEY) ?? 'null') as Record<string, unknown>;
  expect(saved.density).toBe('compact');
  expect(saved.hidden).toEqual(['ram']);
}, 30_000);

test('two tables drawn at one place keep their own columns, there and back, and a switch stores neither as the other', async () => {
  const key = (k: string) => `hub.v3.table.${k}`;
  store().setItem(key('rules'), JSON.stringify({ hidden: ['ram'] }));
  store().setItem(key('dests'), JSON.stringify({ hidden: [] }));
  const hidden = (k: string) => (JSON.parse(store().getItem(key(k)) ?? 'null') as { hidden?: string[] }).hidden;
  let show: (k: string) => void = () => {};
  function Place() {
    const [k, setK] = useState('rules');
    show = setK;
    return <DataTable label="Things" data={rows} columns={columns} getRowId={(r) => r.id} storageKey={k} presentation="table" />;
  }
  const t = await drawTest(<FocusRoot><Routed><Place /></Routed></FocusRoot>, { width: 60, height: 10 });
  try {
    expect(await t.settle()).not.toContain('ram-8g');
    await act(async () => { show('dests'); });
    expect(await t.settle()).toContain('ram-8g');
    await act(async () => { show('rules'); });
    expect(await t.settle()).not.toContain('ram-8g');
    expect([hidden('rules'), hidden('dests')]).toEqual([['ram'], []]);
  } finally { t.renderer.destroy(); }
}, 30_000);
