// A list row's tail (column meta `list: 'tail'`) in the terminal: the web draws it on line 1 after the name; the terminal
// dropped the column, so the Inbox lost its times and the computers rail its states.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | The tail stands on the name's line, after the name and before the status; it is no meta field | 'the tail …' |
// | 2 | An empty tail takes no cell, not even from a name that is cut; a column without the mark draws no tail | 'an empty tail …' |
// | 3 | In a narrow list the name gives way, a short tail stays whole | 'narrow' |
// | 4 | A long tail takes half the row at most and is cut there: the name and the status stay on the row | 'a long tail …' |
import { expect, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { DataTable } from './DataTable';

interface Row { id: string; name: string; subject: string; when: string; state: string }
function Routed({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://hub.term' }));
  return <RouterProvider router={router} />;
}
const data: Row[] = [
  { id: 'a', name: 'Ada Lovelace', subject: 'Engine notes', when: '9:41', state: 'New' },
  { id: 'b', name: 'Grace Hopper of the compiler team', subject: 'A bug', when: '', state: 'Read' },
];
const cols = (tail: 'tail' | false): ColumnDef<Row, any>[] => [
  { id: 'name', header: 'Name', accessorKey: 'name', meta: { list: 'primary' } },
  { id: 'subject', header: 'Subject', accessorKey: 'subject', meta: { list: 'meta' } },
  { id: 'when', header: 'When', accessorKey: 'when', meta: { list: tail }, cell: (c) => (c.getValue() ? <span>{c.getValue()}</span> : null) },
  { id: 'state', header: 'State', accessorKey: 'state', meta: { list: 'status' } },
];
async function lines(tail: 'tail' | false, width = 60): Promise<string[]> {
  const t = await drawTest(<FocusRoot><Routed><DataTable label="Emails" data={data} columns={cols(tail)} getRowId={(r) => r.id} presentation="list" search={false} /></Routed></FocusRoot>, { width, height: 14 });
  let f = await t.settle();
  for (let i = 0; i < 6; i++) { await new Promise((r) => setTimeout(r, 30)); f = await t.settle(); }
  t.renderer.destroy();
  return f.split('\n').map((l) => l.trimEnd());
}
const lineOf = (ls: string[], text: string): string => { const l = ls.find((x) => x.includes(text)); expect(l, `no line with ${text}`).toBeDefined(); return l!; };

test('the tail stands on the name line, after the name and before the status', async () => {
  const ls = await lines('tail');
  expect(lineOf(ls, 'Ada Lovelace')).toMatch(/Ada Lovelace\s+9:41\s+New/);
  expect(lineOf(ls, 'Engine notes')).not.toContain('9:41');
}, 30_000);

test('an empty tail takes no cell, and a column without the mark draws none', async () => {
  const [marked, plain] = [await lines('tail'), await lines(false)];
  expect(plain.join('\n')).not.toContain('9:41');
  expect(lineOf(marked, 'Grace Hopper')).toBe(lineOf(plain, 'Grace Hopper'));
  // 34 cells cut the name: a blank cell kept for nothing would cost it a letter.
  const [narrow, narrowPlain] = [await lines('tail', 34), await lines(false, 34)];
  expect(lineOf(narrow, 'Grace')).toContain('…');
  expect(lineOf(narrow, 'Grace')).toBe(lineOf(narrowPlain, 'Grace'));
}, 60_000);

test('narrow: the name gives way, the tail stays whole', async () => {
  const long = data.map((r) => ({ ...r, name: `${r.name} and everybody else who wrote` }));
  const t = await drawTest(<FocusRoot><Routed><DataTable label="Emails" data={long} columns={cols('tail')} getRowId={(r) => r.id} presentation="list" search={false} /></Routed></FocusRoot>, { width: 34, height: 14 });
  let f = await t.settle();
  for (let i = 0; i < 6; i++) { await new Promise((r) => setTimeout(r, 30)); f = await t.settle(); }
  t.renderer.destroy();
  expect(f).toMatch(/Ada Love.*…\s+9:41\s+New/);
}, 30_000);

test('a long tail is cut at half the row; the name and the status stay', async () => {
  const many = data.map((r) => ({ ...r, when: 'design, research, staging, production, clients, archive' }));
  const t = await drawTest(<FocusRoot><Routed><DataTable label="Computers" data={many} columns={cols('tail')} getRowId={(r) => r.id} presentation="list" search={false} /></Routed></FocusRoot>, { width: 44, height: 14 });
  let f = await t.settle();
  for (let i = 0; i < 6; i++) { await new Promise((r) => setTimeout(r, 30)); f = await t.settle(); }
  t.renderer.destroy();
  expect(f).toMatch(/Ada L.*\sdesign, res.*…\s+New/);
}, 30_000);
