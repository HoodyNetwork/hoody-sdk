// A state with two wordings: the table's column says the long one, list rows a short one through a field of their own
// (`table: false, list: 'status', statusOf`). With no room for the long one the table becomes list rows. Without
// `statusOf` nothing guarded that column: it was dropped, and a narrow table said no state at all (Email's addresses).
import { createColumnHelper } from '@tanstack/react-table';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DataTable } from './DataTable';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

interface Row { id: string; address: string; kind: string }
const rows: Row[] = [{ id: 'a', address: 'ada@example.test', kind: 'Mailbox' }, { id: 'b', address: 'otter@example.test', kind: 'Throwaway' }];
const col = createColumnHelper<Row>();
const columns = [
  col.accessor('address', { header: 'Address', meta: { pinned: true, minWidth: 290 } }),
  col.accessor('kind', { header: 'Kind', meta: { width: '104px', priority: 1, list: 'meta' } }),
  col.display({ id: 'state', header: 'State', meta: { width: '160px', priority: 1, list: false }, cell: () => 'Until Oct 29, 2026' }),
  col.display({ id: 'stateShort', meta: { table: false, list: 'status', statusOf: 'state' }, cell: () => 'Active' }),
];

type Cb = (entries: { target: Element; contentRect: { width: number } }[]) => void;
const observers: { cb: Cb; el?: Element }[] = [];
beforeEach(() => {
  observers.length = 0;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    private o: { cb: Cb; el?: Element };
    constructor(cb: Cb) { this.o = { cb }; observers.push(this.o); }
    observe(el: Element) { this.o.el = el; }
    unobserve() {}
    disconnect() { this.o.el = undefined; }
  };
});
afterEach(() => cleanup());
const width = (w: number) => act(() => { for (const o of observers) if (o.el) o.cb([{ target: o.el, contentRect: { width: w } }]); });

it('room for the long state: the table says it; no room: list rows with the short one, never a table without a state', () => {
  render(<DataTable label="Addresses" data={rows} columns={columns} getRowId={(r) => r.id} />);
  width(700);
  expect(screen.getAllByText('Until Oct 29, 2026')).toHaveLength(2);
  expect(screen.queryByText('Active')).toBeNull();
  // The address and the kind would still fit side by side here.
  width(480);
  expect(screen.getAllByText('Active')).toHaveLength(2);
  expect(screen.queryByText('Until Oct 29, 2026')).toBeNull();
});
