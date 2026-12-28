// Vitest: a fill-mode detail whose page sets `closeDetail` carries a visible × Close at its header's end, so the way back to
// the full-width list is on screen (a reader's list narrows to a rail while it is open, and a pointer has no Esc). Left off,
// the header has no control of the panes: Hide list stands on the line between them.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DetailHeader, ListDetailPage, useSelection } from './ListDetailPage';

function Page({ closeDetail }: { closeDetail?: boolean }) {
  const [sel] = useSelection();
  return (
    <ListDetailPage
      mode="fill"
      {...(closeDetail ? { closeDetail } : {})}
      header={{ title: 'Things' }}
      list={<p>the list</p>}
      detail={sel ? <DetailHeader title={sel} actions={<button type="button">Run</button>} /> : null}
    />
  );
}

async function mount(el: () => React.ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: el }), history: createMemoryHistory({ initialEntries: ['/?sel=atlas'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}

describe('ListDetailPage closeDetail', () => {
  it('draws a Close button at the header\'s end, and pressing it clears the selection', async () => {
    const router = await mount(() => <Page closeDetail />);
    const close = screen.getByRole('button', { name: 'Close details' });
    expect(close.closest('header')?.lastElementChild?.lastElementChild).toBe(close);
    expect(screen.getByRole('button', { name: /Hide list/ }).closest('header')).toBeNull();
    await act(async () => fireEvent.click(close));
    expect(router.state.location.search).toEqual({});
  });

  it('left off, there is Hide list and no Close', async () => {
    await mount(() => <Page />);
    expect(screen.getByRole('button', { name: /Hide list/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Close/ })).toBeNull();
  });
});
