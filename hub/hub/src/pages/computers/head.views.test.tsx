// All computers, by server and by project are one page in several orders: one head, with no tabs under it. The order is a
// choice on the page, and the two addresses from before (/computers/servers, /computers/projects) open theirs.
import { afterEach, describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import page from './page';
import order from './parts/inside/all/strings.en.json';
import strings from './strings.en.json';

const LONG = { timeout: 20000 };
/** The order the page shows: the words on its choice. */
const choice = (word: string) => screen.findByRole('button', { name: (n) => n.includes(word) }, LONG);

function expectOneHead() {
  expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([strings.title]);
  expect(screen.queryByRole('tablist', { name: strings['views.label'] })).toBeNull();
}

describe('computers: one head for every order', () => {
  afterEach(() => localStorage.clear());

  it.each([
    ['/computers', order['sort.server']],
    ['/computers/servers', order['sort.server']],
    ['/computers/projects', order['sort.project']],
  ])('%s: the head once, no tabs, "%s" chosen', async (path, word) => {
    await renderPage(page, { path });
    expect(await choice(word)).toBeInTheDocument();
    expectOneHead();
  }, 60000);

  it('another order from the address of projects leads back to the page, in that order', async () => {
    const r = await renderPage(page, { path: '/computers/projects' });
    await userEvent.click(await choice(order['sort.project']));
    await act(async () => { await userEvent.click(await screen.findByRole('option', { name: (n) => n.includes(order['sort.used']) }, LONG)); });
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/computers'));
    expect(await choice(order['sort.used'])).toBeInTheDocument();
    expectOneHead();
  }, 60000);
});
