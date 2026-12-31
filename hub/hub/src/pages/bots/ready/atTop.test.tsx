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
    const card = await screen.findByRole('button', { name: 'Invoice Desk' }, { timeout: 5000 });
    scrollTo(1600);
    // A card opens its Bot in a window, which moves nothing, and the window leads to the Bot's page.
    await userEvent.click(card);
    const how = await screen.findByRole('button', { name: 'How it works: Invoice Desk' });
    expect(main.scrollTop).toBe(1600);
    await userEvent.click(how);
    expect(await screen.findByRole('heading', { level: 1, name: 'Invoice Desk' })).toBeInTheDocument();
    await waitFor(() => expect(router.state.resolvedLocation?.pathname).toBe('/bots/ready/hoody/invoice-desk'));
    expect(main.scrollTop).toBe(0);
    await act(async () => { router.history.back(); await router.load(); });
    expect(await screen.findByRole('dialog', { name: 'Invoice Desk' })).toBeInTheDocument();
    await waitFor(() => expect(main.scrollTop).toBe(1600));
  });
});
