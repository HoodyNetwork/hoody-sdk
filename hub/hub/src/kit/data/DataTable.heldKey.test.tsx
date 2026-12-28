// A row action's key held down is one press: the browser repeats it about 30 times a second, and each repeat would start the
// action again as soon as the one before has its answer. The row still takes the repeats, so no page shortcut acts on them.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { DataTable } from './DataTable';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

interface Row { id: string; name: string }
const ROWS: Row[] = [{ id: 'a', name: 'alpha' }];
const col = createColumnHelper<Row>();
const COLUMNS = [col.accessor('name', { header: 'Name', meta: { pinned: true } })];

const page: string[] = [];
const onPage = (e: KeyboardEvent) => { if (!e.defaultPrevented) page.push(e.key); };

afterEach(() => {
  window.removeEventListener('keydown', onPage);
  page.length = 0;
  cleanup();
});

describe('DataTable: the key of a row action, held down', () => {
  it('runs the action once and passes no repeat on; let go and pressed again, it runs again', () => {
    window.addEventListener('keydown', onPage);
    const ran = vi.fn();
    render(<DataTable label="Things" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} actions={(r) => [{ id: 'run', label: 'Run now', key: 'r', onAction: () => ran(r.id) }]} />);
    const row = screen.getByText('alpha').closest('tr')!;
    fireEvent.keyDown(row, { key: 'r' });
    fireEvent.keyDown(row, { key: 'r', repeat: true });
    fireEvent.keyDown(row, { key: 'r', repeat: true });
    expect(ran.mock.calls).toEqual([['a']]);
    expect(page).toEqual([]);
    fireEvent.keyUp(row, { key: 'r' });
    fireEvent.keyDown(row, { key: 'r' });
    expect(ran.mock.calls).toEqual([['a'], ['a']]);
  });
});
