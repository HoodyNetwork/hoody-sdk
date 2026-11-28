// Vitest: emptyAppearance="ticket" draws an embedded table's nothing-yet state as a blank ticket (CutFrame ticket
// "blank": the sentence in the body, an empty decorative stub marking the tear line). A table with rows, a bare table
// and a list pane's table keep their own empty state.
import { createColumnHelper } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ListPaneContext } from '../layouts/pane';
import { EmptyState } from '../states/States';
import { DataTable } from './DataTable';
import { useDataView } from './DataTableView';

interface Row {
  id: string;
  name: string;
}
const col = createColumnHelper<Row>();
const COLUMNS = [col.accessor('name', { header: 'Name', meta: { pinned: true } })];

function Table({ rows = [], bare }: { rows?: Row[]; bare?: boolean }) {
  const view = useDataView({ rows, columns: COLUMNS, getRowId: (r) => r.id, search: false });
  return <DataTable label="Rows" columns={COLUMNS} view={view} bare={bare} emptyAppearance="ticket" empty={<EmptyState size="compact" title="No earnings yet" />} />;
}

async function mount(node: ReactNode) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <>{node}</> }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

describe('DataTable emptyAppearance="ticket"', () => {
  afterEach(cleanup);

  it('the empty state sits on a blank ticket, its stub decoration only', async () => {
    await mount(<Table />);
    const wrap = document.querySelector('[data-dataview-empty]') as HTMLElement;
    const ticket = wrap.querySelector('[data-ticket="blank"]') as HTMLElement;
    expect(ticket).not.toBeNull();
    expect(ticket).toContainElement(screen.getByText('No earnings yet'));
    const stub = ticket.querySelector('[data-ticket-seam]') as HTMLElement;
    expect(stub).toHaveAttribute('aria-hidden', 'true');
    expect(stub.textContent).toBe('');
  });

  it('a table with rows draws no ticket', async () => {
    await mount(<Table rows={[{ id: 'a', name: 'atlas' }]} />);
    expect(screen.getByText('atlas')).toBeInTheDocument();
    expect(document.querySelector('[data-ticket]')).toBeNull();
  });

  it('a bare table and a list pane\'s table keep their own empty state', async () => {
    await mount(<Table bare />);
    expect(screen.getByText('No earnings yet')).toBeInTheDocument();
    expect(document.querySelector('[data-ticket]')).toBeNull();
    cleanup();
    await mount(
      <ListPaneContext.Provider value={{ list: true }}>
        <Table />
      </ListPaneContext.Provider>,
    );
    expect(document.querySelector('[data-ticket]')).toBeNull();
    expect(screen.getByText('No earnings yet')).toBeInTheDocument();
  });
});
