// DetailPage uses the same frameless menu button in a pane and on a full page.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { DetailPage } from './Layouts';
import { DetailPaneContext } from './pane';

async function mount(el: () => ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: el }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

const PANE = { mode: 'fill' as const, listHidden: false, toggleList: () => undefined, close: () => undefined };
const menu = [{ id: 'remove', label: 'Remove domain', onAction: () => undefined }];

function Detail({ pane }: { pane: boolean }) {
  const page = (
    <DetailPage header={{ title: 'example.test' }} menu={menu} menuLabel="Domain actions">
      <p>the body</p>
    </DetailPage>
  );
  return pane ? <DetailPaneContext.Provider value={PANE}>{page}</DetailPaneContext.Provider> : page;
}

describe('DetailPage ⋯ menu', () => {
  it.each([['a full page', false], ['a list/detail pane', true]])('is frameless on %s', async (_n, pane) => {
    await mount(() => <Detail pane={pane} />);
    expect(screen.getByRole('button', { name: 'Domain actions' })).toHaveClass('ghost', 'iconOnly');
  });
});
