// Vitest: a side pane whose page sets `detailStays` is a frame of its own beside the list: no ×, and Esc closes nothing. Left
// off, a side pane is the drawer it was. The two gaps between the panes stand in the CSS and in the code, and must agree.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { DetailHeader, ListDetailPage } from './ListDetailPage';

async function mount(stays: boolean) {
  const onClose = vi.fn();
  const Page = () => (
    <ListDetailPage
      mode="side"
      {...(stays ? { detailStays: true } : {})}
      header={{ title: 'Things' }}
      selected="one"
      onClose={onClose}
      list={<button type="button">row one</button>}
      detail={<DetailHeader title="one" actions={<button type="button">Run</button>} />}
    />
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return onClose;
}
const escapeIn = (name: string) => act(async () => { fireEvent.keyDown(screen.getByRole('button', { name }), { key: 'Escape' }); });

describe('detailStays', () => {
  it('draws no Close, and Esc closes nothing, from the list or from the pane', async () => {
    const onClose = await mount(true);
    expect(screen.queryByRole('button', { name: /Close/ })).toBeNull();
    await escapeIn('row one');
    await escapeIn('Run');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'one' })).toBeInTheDocument();
  });
  it('left off, the pane has its Close and Esc closes it', async () => {
    const onClose = await mount(false);
    expect(screen.getByRole('button', { name: /Close/ })).toBeInTheDocument();
    await escapeIn('row one');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('the gap in the CSS is the one the code counts with', () => {
    const read = (file: string) => readFileSync(join(import.meta.dirname, file), 'utf8');
    const token = /\.stays \{\s*--ld-sep: var\((--sp-\d)\)/.exec(read('ListDetailPage.module.css'))?.[1];
    const px = new RegExp(`${token}: (\\d+)px`).exec(read('../tokens.css'))?.[1];
    expect(px).toBeDefined();
    expect(/const SEP_STAYS = (\d+);/.exec(read('ListDetailPage.tsx'))?.[1]).toBe(px);
  });
});
