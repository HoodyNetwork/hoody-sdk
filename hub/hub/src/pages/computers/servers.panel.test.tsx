// Where the computers stand by server, a server's name opens its window.
import { describe, expect, it } from 'vitest';
import { fixtureWorld } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import sd from './parts/ServerDetail.strings.en.json';

const SERVER = fixtureWorld.servers[0];
if (!SERVER) throw new Error('fixture servers');
const T = { timeout: 15_000 };
const press = async (name: string) =>
  userEvent.click(within(await screen.findByRole('region', { name }, T)).getByRole('link', { name }));

describe('computers: a server opens its window', () => {
  it('pressing its name opens the window, titled with the server, and closing it leaves no id in the URL', async () => {
    const { router } = await renderPage(page, { path: '/computers/servers' });
    await press(SERVER.display_name);
    expect(await screen.findByRole('dialog', { name: SERVER.display_name }, T)).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), T);
    expect(router.state.location.href).not.toContain(SERVER.id);
  }, 60_000);

  it('with earlier rentals of the same server, its name opens the one that runs now, and each other one is a press away', async () => {
    await renderPage(page, { path: '/computers/servers', state: 'rentalHistory' });
    await press(SERVER.display_name);
    const d = await screen.findByRole('dialog', { name: SERVER.display_name }, T);
    await waitFor(() => expect(d).toHaveAccessibleDescription(/Active/), T);
    await userEvent.click(within(d).getByRole('button', { name: /^Rental history/ }));
    const list = await within(d).findByRole('list', { name: 'Rental history' }, T);
    const earlier = within(list).getAllByRole('listitem').find((x) => x.textContent?.includes(sd['sd.status.expired']))!;
    await userEvent.click(within(earlier).getByText(/^Rental \d/));
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveAccessibleDescription(new RegExp(sd['sd.status.expired'])), T);
  }, 60_000);
});
