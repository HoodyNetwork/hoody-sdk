// Vitest: a row that opens on a click opens once for a double click. The second click of a double click lands on whatever
// the first one put under the mouse (the next folder's row), so it opens nothing. Two clicks with a pause, Enter and a
// row that is picked by a click stay as they are.
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { DataTable } from './DataTable';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

interface Row {
  id: string;
}
const col = createColumnHelper<Row>();
const COLUMNS = [col.accessor('id', { header: 'Name', meta: { pinned: true, list: 'primary' } })];
const rowsOf = (...ids: string[]): Row[] => ids.map((id) => ({ id }));
const row = (id: string) => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)!;

describe('a double click on a row that opens', () => {
  it('opens the row once', async () => {
    const open = vi.fn();
    render(<DataTable label="Files" data={rowsOf('a', 'b')} columns={COLUMNS} getRowId={(r) => r.id} onRowAction={open} />);
    await userEvent.dblClick(screen.getByText('a'));
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0]![0]).toEqual({ id: 'a' });
  });

  it('opens one folder, not the folder that comes up under the mouse', () => {
    const opened: string[] = [];
    function Folders() {
      const [at, setAt] = useState('');
      return <DataTable label="Files" data={rowsOf(`${at}/x`, `${at}/y`)} columns={COLUMNS} getRowId={(r) => r.id} onRowAction={(r) => { opened.push(r.id); setAt(r.id); }} />;
    }
    render(<Folders />);
    fireEvent.click(row('/x'), { detail: 1 });
    fireEvent.click(row('/x/x'), { detail: 2 });
    expect(opened).toEqual(['/x']);
    // The next single click opens as ever.
    fireEvent.click(row('/x/x'), { detail: 1 });
    expect(opened).toEqual(['/x', '/x/x']);
  });

  it('two clicks with a pause and the Enter key each open', async () => {
    const open = vi.fn();
    render(<DataTable label="Files" data={rowsOf('a', 'b')} columns={COLUMNS} getRowId={(r) => r.id} onRowAction={open} />);
    fireEvent.click(row('a'), { detail: 1 });
    fireEvent.click(row('a'), { detail: 1 });
    expect(open).toHaveBeenCalledTimes(2);
    row('b').focus();
    await userEvent.keyboard('{Enter}');
    expect(open).toHaveBeenCalledTimes(3);
    expect(open.mock.calls[2]![0]).toEqual({ id: 'b' });
  });
});
