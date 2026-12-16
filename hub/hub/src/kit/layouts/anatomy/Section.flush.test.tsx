// Vitest: an AnatomySection `flush` body is a flush body for the tables in it: it carries data-flush, which DataTable reads
// (DataTable.tsx edge-pad effect) so a fit column at a row end budgets the body's wide insets (--dt-first-inset, --dt-actions-end)
// and not the 4 px default. Without the attribute a clipped first or last column is back in every flush section.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { AnatomySection } from './Section';

async function mount(el: () => ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: el }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

describe('AnatomySection flush body', () => {
  afterEach(cleanup);

  it('flush: the body is marked data-flush, so a table inside reads the section insets', async () => {
    await mount(() => (
      <AnatomySection id="rows" title="Rows" flush state={{ kind: 'ready' }}>
        <p>rows</p>
      </AnatomySection>
    ));
    expect(screen.getByText('rows').closest('[data-flush]')).not.toBeNull();
  });

  it('not flush: no mark (the table keeps the --sp-4 default)', async () => {
    await mount(() => (
      <AnatomySection id="rows" title="Rows" state={{ kind: 'ready' }}>
        <p>rows</p>
      </AnatomySection>
    ));
    expect(screen.getByText('rows').closest('[data-flush]')).toBeNull();
  });
});
