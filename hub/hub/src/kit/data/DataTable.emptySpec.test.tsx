// Vitest: a DataTable's `emptySpec` is drawn by the kit as the strict Section draws an EmptySpec (title, body, the spec's
// own action), in a list pane too; a page's `empty` element wins over it; 'primary' draws no action (a table has no
// section primary to move).
import { createColumnHelper } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EmptySpec } from '../layouts/anatomy/types';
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

function Table({ spec, empty }: { spec: EmptySpec; empty?: ReactNode }) {
  const view = useDataView({ rows: [] as Row[], columns: COLUMNS, getRowId: (r) => r.id, search: ['name'] });
  return <DataTable label="Rows" columns={COLUMNS} view={view} emptySpec={spec} {...(empty ? { empty } : {})} />;
}

async function mount(node: ReactNode) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <>{node}</> }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

describe('DataTable emptySpec', () => {
  afterEach(cleanup);

  it('draws the spec: its title, body and own action, in a list pane', async () => {
    const onPress = vi.fn();
    await mount(
      <ListPaneContext.Provider value={{ list: true }}>
        <Table spec={{ title: 'Nothing in Spam', body: 'Spam lands here.', icon: 'inbox', action: { id: 'inbox', label: 'Open Inbox', onPress } }} />
      </ListPaneContext.Provider>,
    );
    expect(screen.getByText('Nothing in Spam')).toBeInTheDocument();
    expect(screen.getByText('Spam lands here.')).toBeInTheDocument();
    expect(screen.queryByText('Nothing here yet')).toBeNull();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Open Inbox' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("'primary' and 'none' draw no action", async () => {
    for (const action of ['primary', 'none'] as const) {
      await mount(<Table spec={{ title: 'Nothing in Sent', body: 'What you send shows here.', action }} />);
      expect(screen.getByText('Nothing in Sent')).toBeInTheDocument();
      expect(screen.queryByRole('button')).toBeNull();
      cleanup();
    }
  });

  it("a page's `empty` element wins over the spec", async () => {
    await mount(<Table spec={{ title: 'From the spec', body: 'x' }} empty={<EmptyState title="From the page" />} />);
    expect(screen.getByText('From the page')).toBeInTheDocument();
    expect(screen.queryByText('From the spec')).toBeNull();
  });
});
