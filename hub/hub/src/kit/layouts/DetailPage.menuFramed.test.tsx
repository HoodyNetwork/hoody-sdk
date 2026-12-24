// DetailPage uses the same framed ⋯ button in a pane and on a full page: in every head the ⋯ keeps its border (HUB-GUIDE
// "The parts of a card"); only the one at the end of a list row is bare dots.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
  it.each([['a full page', false], ['a list/detail pane', true]])('is framed on %s', async (_n, pane) => {
    await mount(() => <Detail pane={pane} />);
    const more = screen.getByRole('button', { name: 'Domain actions' });
    expect(more).toHaveClass('iconOnly', 'more');
    expect(more).toHaveAttribute('data-more', '');
  });

  it('no width takes the frame away again', () => {
    const css = readFileSync(join(import.meta.dirname, 'ListDetailPage.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/\[data-more\]/.test(m[1]!)) expect(m[2], m[1]!.trim()).not.toMatch(/--plate(-line)?\s*:/);
  });
});
