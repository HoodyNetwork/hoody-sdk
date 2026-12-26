// A Bot opened from far down the list shows its title first; the list keeps its place for the way back; a drawer moves nothing.
import { beforeAll, describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import page from '../page';

beforeAll(async () => {
  await Promise.all([import('../view'), import('./Ready')]);
}, 60_000);

/** The page inside a scrolling <main>, as the shell draws it. */
async function open(path: string) {
  const { router, container } = await renderPage(page, { path: `/bots${path}` });
  const main = document.createElement('main');
  document.body.append(main);
  main.append(container);
  const scrollTo = (top: number) => {
    main.scrollTop = top;
    main.dispatchEvent(new Event('scroll'));
  };
  return { router, main, scrollTo };
}

describe('where a ready-made Bot\'s page opens', () => {
  it('at its title, also from far down the list, and Back finds the list where it was', async () => {
    const { router, main, scrollTo } = await open('/ready');
    const rowOf = (id: string) => waitFor(() => {
      const row = document.querySelector<HTMLElement>(`tr[data-row-id="${id}"]`);
      if (!row) throw new Error(`no row of ${id}`);
      return row;
    }, { timeout: 5000 });
    const row = await rowOf('hoody/paper-clerk');
    scrollTo(1600);
    // A row shows its Bot in the panel beside the list, and the panel leads to the Bot's page.
    await userEvent.click(row);
    await userEvent.click(await screen.findByRole('button', { name: 'How it works: Paper Clerk' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Paper Clerk' })).toBeInTheDocument();
    await waitFor(() => expect(router.state.resolvedLocation?.pathname).toBe('/bots/ready/hoody/paper-clerk'));
    expect(main.scrollTop).toBe(0);
    await act(async () => { router.history.back(); await router.load(); });
    expect(await rowOf('hoody/site-guard')).toBeInTheDocument();
    await waitFor(() => expect(main.scrollTop).toBe(1600));
  });

  it('the Add drawer, opened and closed, leaves the page where the person had scrolled it', async () => {
    const { router, main, scrollTo } = await open('/ready/hoody/site-guard');
    await screen.findByRole('heading', { level: 1, name: 'Site Guard' });
    scrollTo(300);
    await userEvent.click(screen.getByRole('button', { name: /^Add/ }));
    await waitFor(() => expect(router.state.resolvedLocation?.searchStr).toContain('drawer=add'));
    expect(main.scrollTop).toBe(300);
    await act(async () => { router.history.back(); await router.load(); });
    await waitFor(() => expect(router.state.resolvedLocation?.searchStr).not.toContain('drawer'));
    expect(main.scrollTop, 'closed again').toBe(300);
  });
});
