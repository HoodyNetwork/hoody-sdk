// A row action that is off keeps its key: the row takes it and does nothing. Passed on, a page shortcut of the same letter
// would act on what is open beside the list, not on the row in focus. A key no action of the row has goes on.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { DataTable } from './DataTable';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

interface Row { id: string; name: string }
const ROWS: Row[] = [{ id: 'a', name: 'alpha' }, { id: 'b', name: 'bravo' }];
const col = createColumnHelper<Row>();
const COLUMNS = [col.accessor('name', { header: 'Name', meta: { pinned: true } })];

/** The page's shortcuts as the shell runs them: on the window, only for a key nothing before has taken. */
const page: string[] = [];
const onPage = (e: KeyboardEvent) => { if (!e.defaultPrevented) page.push(e.key); };

afterEach(() => {
  window.removeEventListener('keydown', onPage);
  page.length = 0;
  cleanup();
});

describe('DataTable: the key of a row action', () => {
  it('is taken while the action is off, runs it while on, and any other key goes on to the page', () => {
    window.addEventListener('keydown', onPage);
    const ran = vi.fn();
    render(
      <DataTable
        label="Things"
        data={ROWS}
        columns={COLUMNS}
        getRowId={(r) => r.id}
        actions={(r) => [{ id: 'term', label: 'Open terminal', key: 't', isDisabled: r.id === 'a', disabledReason: 'No terminal here', onAction: () => ran(r.id) }]}
      />,
    );
    const row = (name: string) => screen.getByText(name).closest('tr')!;
    fireEvent.keyDown(row('alpha'), { key: 't' });
    expect(ran).not.toHaveBeenCalled();
    expect(page).toEqual([]);
    fireEvent.keyDown(row('bravo'), { key: 't' });
    expect(ran.mock.calls).toEqual([['b']]);
    expect(page).toEqual([]);
    fireEvent.keyDown(row('alpha'), { key: 'q' });
    expect(page).toEqual(['q']);
  });
});
