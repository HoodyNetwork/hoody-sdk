// An opened computer is a page: Escape closes windows and menus, never the page (QA 3lo-33).
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import page from './page';

describe('an opened computer and Escape', () => {
  it('with no window open, Escape stays on the computer', async () => {
    const { router } = await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await screen.findByRole('heading', { level: 1, name: /atlas/ }, { timeout: 20_000 });
    const before = (router.state.location.search as Record<string, unknown>).sel;
    expect(before).toMatch(/^atlas\./);
    await userEvent.keyboard('{Escape}');
    await new Promise((r) => setTimeout(r, 300));
    expect((router.state.location.search as Record<string, unknown>).sel).toMatch(/^atlas\./);
    expect(screen.getByRole('heading', { level: 1, name: /atlas/ })).toBeInTheDocument();
  }, 40_000);
});
