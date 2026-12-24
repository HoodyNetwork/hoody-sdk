// Vitest: ListDetailPage detailAt="replace" (a theme's `detail: replace`): an open detail is
// the one pane at every width, as below 846 px: the page is marked (the CSS hides the list, the header and the handle and
// shows "‹ <page>"), the header has no pane control (no Hide list, no ×), `\` does nothing, focus moves to the detail's
// title in both modes, and "‹ <page>" closes it. With nothing open, or without the prop, the page is as before.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DetailHeader, ListDetailPage, useSelection } from './ListDetailPage';

function Page({ mode, detailAt }: { mode: 'fill' | 'side'; detailAt?: 'side' | 'replace' }) {
  const [sel] = useSelection();
  return (
    <ListDetailPage
      mode={mode}
      {...(detailAt ? { detailAt } : {})}
      header={{ title: 'Things' }}
      list={<p>the list</p>}
      detail={sel ? <DetailHeader title={sel} /> : null}
    />
  );
}

async function mount(el: () => React.ReactElement, at = '/?sel=atlas') {
  const router = createRouter({ routeTree: createRootRoute({ component: el }), history: createMemoryHistory({ initialEntries: [at] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  // The focus move waits a frame.
  await act(async () => new Promise((r) => requestAnimationFrame(() => r(undefined))));
  return router;
}
const root = () => document.querySelector('[data-detail-at]');

describe('ListDetailPage detailAt="replace"', () => {
  for (const mode of ['fill', 'side'] as const) {
    it(`${mode}: an opened detail is the one pane: marked, no pane control, focus on its title`, async () => {
      const router = await mount(() => <Page mode={mode} detailAt="replace" />, '/');
      await act(async () => router.navigate({ to: '/', search: { sel: 'atlas' } }));
      await act(async () => new Promise((r) => requestAnimationFrame(() => r(undefined))));
      expect(root()?.getAttribute('data-detail-at')).toBe('replace');
      expect(screen.queryByRole('button', { name: /Hide list/ })).toBeNull();
      expect(screen.queryByRole('button', { name: /Close/ })).toBeNull();
      expect(document.activeElement?.textContent).toBe('atlas');
    });
  }

  it('"‹ <page>" closes it', async () => {
    const router = await mount(() => <Page mode="fill" detailAt="replace" />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Things' })));
    expect(router.state.location.search).toEqual({});
  });

  it('\\ does not hide the list (there is none beside the detail)', async () => {
    const router = await mount(() => <Page mode="fill" detailAt="replace" />);
    await act(async () => fireEvent.keyDown(document.body, { key: '\\' }));
    expect(router.state.location.search).toEqual({ sel: 'atlas' });
  });

  it('nothing open: the list as always (the mark is there, the CSS draws one pane only with a detail)', async () => {
    await mount(() => <Page mode="fill" detailAt="replace" />, '/');
    expect(screen.getByText('the list')).toBeInTheDocument();
    expect(document.querySelector('[class*="hasDetail"]')).toBeNull();
  });

  it('without it (side, the default): Hide list is there, no mark', async () => {
    await mount(() => <Page mode="fill" />);
    expect(root()).toBeNull();
    expect(screen.getByRole('button', { name: /Hide list/ })).toBeInTheDocument();
  });

  it('the CSS draws replace as the one-pane screen (each rule of the ldpage query has its replace twin)', () => {
    const css = readFileSync(join(__dirname, 'ListDetailPage.module.css'), 'utf8');
    for (const sel of ['.replace.hasDetail .split', '.replace.hasDetail .list', '.replace.hasDetail .header', '.replace.hasDetail .handle', '.replace.hasDetail .paneCtl', '.replace.hasDetail .back', '.replace.hasDetail .detailHeader']) {
      expect(css, sel).toContain(sel);
    }
  });
});
