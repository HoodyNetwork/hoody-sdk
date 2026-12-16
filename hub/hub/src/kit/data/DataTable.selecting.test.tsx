// Vitest: a list's selecting mode always has a way out. With nothing picked the bar still shows its count and "Done";
// Escape on a row ends the mode; the View menu's item ends it whether the checks came from the menu or from a key.
import { fireEvent, render, screen } from '@testing-library/react';
import { createColumnHelper } from '@tanstack/react-table';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DataTable } from './DataTable';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

interface Row {
  id: string;
  name: string;
}
const col = createColumnHelper<Row>();
const COLUMNS = [col.accessor('name', { header: 'Name', meta: { pinned: true, list: 'primary' } })];
const ROWS: Row[] = [
  { id: 'a', name: 'alpha' },
  { id: 'b', name: 'bravo' },
];
const rowOf = (name: string) => screen.getByText(name).closest('tr') as HTMLTableRowElement;
const picked = () => screen.getByTestId('sel').textContent;
const opened: string[] = [];

function Mail() {
  const [sel, setSel] = useState<Set<string>>(() => new Set());
  return (
    <>
      <output data-testid="sel">{[...sel].sort().join(',')}</output>
      <DataTable label="Mail" presentation="list" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} selectable selectedIds={sel} onSelectionChange={setSel} bulkActions={() => <span>bulk</span>} onRowAction={(r) => opened.push(r.id)} />
    </>
  );
}

const startSelecting = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'View options' }));
  fireEvent.click(await screen.findByText('Select'));
};
const hasChecks = () => screen.queryAllByRole('checkbox').length > 0;

describe('a list in selecting mode', () => {
  it('shows its bar with nothing picked: the count and a button that ends the mode', async () => {
    render(<Mail />);
    await startSelecting();
    expect(hasChecks()).toBe(true);
    expect(screen.getByText('0 selected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Done/ }));
    expect(hasChecks()).toBe(false);
    expect(screen.queryByText('0 selected')).toBeNull();
  });

  it('rows toggle while it lasts and open again after it ends', async () => {
    opened.length = 0;
    render(<Mail />);
    await startSelecting();
    fireEvent.click(rowOf('alpha'));
    expect(picked()).toBe('a');
    expect(opened).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: /^Clear/ }));
    expect(picked()).toBe('');
    fireEvent.click(rowOf('bravo'));
    expect(opened).toEqual(['b']);
  });

  it('Escape on a row ends the mode even with nothing picked', async () => {
    render(<Mail />);
    await startSelecting();
    fireEvent.keyDown(rowOf('alpha'), { key: 'Escape' });
    expect(hasChecks()).toBe(false);
  });

  it('a row picked by key makes the View item read "Done", and pressing it stops at once', async () => {
    render(<Mail />);
    fireEvent.keyDown(rowOf('alpha'), { key: ' ' });
    expect(picked()).toBe('a');
    expect(hasChecks()).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'View options' }));
    fireEvent.click(await screen.findByText('Done'));
    expect(picked()).toBe('');
    expect(hasChecks()).toBe(false);
  });
});
