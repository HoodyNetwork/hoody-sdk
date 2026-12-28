// Vitest: the bands a folder view shares with the other pane (held changes, uploads and extract results, the
// link-download band) when both sides show the same computer. Side by side they are split between the two panes; a
// pane drawn alone (one side at a time on a phone, or one pane) shows them all, so none goes missing.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen } from '@app/testing';
import type * as Changes from './changes';
import page from './page';

const L = vi.hoisted(() => ({ phone: true }));
vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useIsPhone: () => L.phone }));
// The bands stand in as markers: which pane drew them, whether the uploads are shown there, and whether a held change
// whose source folder is pane A's is shown there.
vi.mock('./changes', async (orig) => {
  const m = await orig<typeof Changes>();
  return {
    ...m,
    HeldBand: ({ only, showUploads }: { only?: (id: { path: string }) => boolean; showUploads?: boolean }) => (
      <div data-testid="held" data-uploads={String(showUploads ?? true)} data-owns-a={String(only ? only({ path: '/home/ada/a.txt' }) : true)} />
    ),
  };
});
vi.mock('./link/LinkBand', () => ({ LinkBand: () => <div data-testid="link-band" /> }));

// Both sides on atlas: pane A in Ada's home folder, pane B in a second top-level folder.
const TWO = '/files?files=old&a=atlas.00a1&ap=%2Fhome%2Fada&b=atlas.00a1&bp=%2Fsrv&panes=two';

describe('both sides on one computer', () => {
  it('on a phone, side B drawn alone shows every band: held changes of pane A’s folder, uploads and the link band', async () => {
    L.phone = true;
    await renderPage(page, { path: `${TWO}&side=b` });
    const held = await screen.findByTestId('held', {}, { timeout: 8000 });
    expect(screen.getAllByTestId('held')).toHaveLength(1);
    expect(held).toHaveAttribute('data-uploads', 'true');
    expect(held).toHaveAttribute('data-owns-a', 'true');
    expect(screen.getAllByTestId('link-band')).toHaveLength(1);
  }, 40000);

  it('side by side the two panes split them: uploads and the link band in pane A, a held change in its source folder’s pane', async () => {
    L.phone = false;
    await renderPage(page, { path: TWO });
    await vi.waitFor(() => expect(screen.getAllByTestId('held')).toHaveLength(2), { timeout: 8000 });
    const [a, b] = screen.getAllByTestId('held');
    expect(a).toHaveAttribute('data-uploads', 'true');
    expect(b).toHaveAttribute('data-uploads', 'false');
    expect(a).toHaveAttribute('data-owns-a', 'true');
    expect(b).toHaveAttribute('data-owns-a', 'false');
    expect(screen.getAllByTestId('link-band')).toHaveLength(1);
  }, 40000);
});
