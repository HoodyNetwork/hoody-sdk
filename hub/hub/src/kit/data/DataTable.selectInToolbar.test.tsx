// Vitest: selectInToolbar puts Select in sight as a labelled toolbar button (on a phone the only way to select
// was an unlabelled view-menu icon). The view menu then has no Select item of its own. While the bulk bar shows, its own
// Done or Clear is the one way out (no second button), and a selection that empties ends selecting mode.
// A rail list keeps the page's search words.
import { fireEvent, render, screen } from '@testing-library/react';
import { createColumnHelper } from '@tanstack/react-table';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DataTable } from './DataTable';
import { ListPaneContext } from '../layouts/pane';
import tt from './DataTable.strings.en.json';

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

function Mail({ inBar }: { inBar: boolean }) {
  const [sel, setSel] = useState<Set<string>>(() => new Set());
  return (
    <>
      {/* The page's own end of a bulk action: it clears the picks. */}
      <button type="button" onClick={() => setSel(new Set())}>page clears</button>
      <DataTable label="Mail" presentation="list" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} selectable selectInToolbar={inBar} selectedIds={sel} onSelectionChange={setSel} bulkActions={() => <span>bulk</span>} onRowAction={() => undefined} />
    </>
  );
}
const startName = new RegExp(`^${tt['select.start']}`);
const stopName = new RegExp(`^${tt['select.stop']}`);

describe('selectInToolbar', () => {
  it('shows Select as a labelled button that starts selecting', async () => {
    render(<Mail inBar />);
    const start = screen.getByRole('button', { name: startName });
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    fireEvent.click(start);
    expect(screen.queryAllByRole('checkbox').length).toBeGreaterThan(0);
  });

  it('the view menu then has no Select item', async () => {
    render(<Mail inBar />);
    fireEvent.click(screen.getByRole('button', { name: 'View options' }));
    await screen.findByText('Compact');
    expect(screen.queryByRole('menuitem', { name: startName })).toBeNull();
  });

  it('without it, selecting stays in the view menu only', () => {
    render(<Mail inBar={false} />);
    expect(screen.queryByRole('button', { name: startName })).toBeNull();
  });

  it('while the bulk bar shows, the bar\'s own Done or Clear is the only way out', () => {
    render(<Mail inBar />);
    fireEvent.click(screen.getByRole('button', { name: startName }));
    // Nothing picked yet: the bar's count and its Done, and no second Done in the toolbar.
    expect(screen.getAllByRole('button', { name: stopName })).toHaveLength(1);
    fireEvent.click(screen.getByText('alpha'));
    expect(screen.getByText('bulk')).toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: stopName })).toHaveLength(0);
    expect(screen.queryAllByRole('button', { name: startName })).toHaveLength(0);
  });

  it('a selection the page clears ends selecting mode: rows open again, no checks', () => {
    render(<Mail inBar />);
    fireEvent.click(screen.getByRole('button', { name: startName }));
    fireEvent.click(screen.getByText('alpha'));
    expect(screen.getByText('bulk')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'page clears' }));
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.getByRole('button', { name: startName })).toBeInTheDocument();
  });
});

describe('the search box in a rail', () => {
  it('keeps the page\'s own words ("Search Inbox"), never the plain Search', () => {
    render(
      <ListPaneContext.Provider value={{ list: true, rail: true }}>
        <DataTable label="Mail" presentation="list" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} search="Search Inbox" />
      </ListPaneContext.Provider>,
    );
    expect(screen.getByPlaceholderText('Search Inbox')).toBeInTheDocument();
  });
});
