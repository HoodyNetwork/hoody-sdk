// Vitest: the bar's "Done (Esc)" keeps its word when no row holds the focus. Pressing Select hands its place to the bar, so
// the focus falls to the page; Escape there, or on the bar's own Done, ends selecting mode and clears the picks, as Done
// does. It never does while typing in a field, under an open dialog or menu, or when something else took the key.
import { fireEvent, render, screen } from '@testing-library/react';
import { createColumnHelper } from '@tanstack/react-table';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DataTable } from './DataTable';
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

function Mail({ dialog = false, pageTakesEsc = false }: { dialog?: boolean; pageTakesEsc?: boolean }) {
  const [sel, setSel] = useState<Set<string>>(() => new Set());
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- a stand-in for a page that takes Escape itself
    <div onKeyDown={(e) => { if (pageTakesEsc && e.key === 'Escape') e.preventDefault(); }}>
      <output data-testid="sel">{[...sel].sort().join(',')}</output>
      <input aria-label="Search mail" />
      <button type="button">page button</button>
      {dialog && <div role="dialog" aria-modal="true" aria-label="Move to"><button type="button">in dialog</button></div>}
      <DataTable label="Mail" presentation="list" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} selectable selectInToolbar selectedIds={sel} onSelectionChange={setSel} bulkActions={() => <span>bulk</span>} onRowAction={() => undefined} />
    </div>
  );
}

const hasChecks = () => screen.queryAllByRole('checkbox').length > 0;
const picked = () => screen.getByTestId('sel').textContent;
const startSelecting = () => {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${tt['select.start']}`) }));
  expect(hasChecks()).toBe(true);
};
const pickAlpha = () => {
  fireEvent.click(screen.getByText('alpha').closest('tr') as HTMLElement);
  expect(picked()).toBe('a');
};

describe('Escape ends selecting mode like Done', () => {
  it('from the page, after Select gave its place to the bar', () => {
    render(<Mail />);
    startSelecting();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(hasChecks()).toBe(false);
    expect(screen.getByRole('button', { name: new RegExp(`^${tt['select.start']}`) })).toBeInTheDocument();
  });

  it('clears the picks too', () => {
    render(<Mail />);
    startSelecting();
    pickAlpha();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(picked()).toBe('');
    expect(hasChecks()).toBe(false);
  });

  it('from the bar\'s own Done, before the page around can take the key', () => {
    render(<Mail pageTakesEsc />);
    startSelecting();
    fireEvent.keyDown(screen.getByRole('button', { name: /^Done/ }), { key: 'Escape' });
    expect(hasChecks()).toBe(false);
  });

  it('from another button of the page', () => {
    render(<Mail />);
    startSelecting();
    fireEvent.keyDown(screen.getByRole('button', { name: 'page button' }), { key: 'Escape' });
    expect(hasChecks()).toBe(false);
  });

  it('not while typing in a field', () => {
    render(<Mail />);
    startSelecting();
    pickAlpha();
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Search mail' }), { key: 'Escape' });
    expect(hasChecks()).toBe(true);
    expect(picked()).toBe('a');
  });

  it('not under an open dialog', () => {
    render(<Mail dialog />);
    startSelecting();
    fireEvent.keyDown(screen.getByRole('button', { name: 'in dialog' }), { key: 'Escape' });
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(hasChecks()).toBe(true);
  });

  it('not when the page already took the key', () => {
    render(<Mail pageTakesEsc />);
    startSelecting();
    fireEvent.keyDown(screen.getByRole('button', { name: 'page button' }), { key: 'Escape' });
    expect(hasChecks()).toBe(true);
  });

  it('other keys leave the mode alone', () => {
    render(<Mail />);
    startSelecting();
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(hasChecks()).toBe(true);
  });
});
