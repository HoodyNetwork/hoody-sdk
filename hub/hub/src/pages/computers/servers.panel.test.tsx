// On the Servers view the whole row opens the server panel; its "N computers" link still goes to the list.
import { describe, expect, it } from 'vitest';
import { fixtureWorld } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import sd from './parts/ServerDetail.strings.en.json';

const SERVER = fixtureWorld.servers[0];
if (!SERVER) throw new Error('fixture servers');
const rowOf = async (name: string) => (await screen.findByText(name, { selector: 'strong' }, { timeout: 8000 })).closest('[data-row-id]') as HTMLElement;

describe('computers: Servers rows open the server panel', () => {
  it('pressing a row opens its panel, titled with the server, and closing it leaves no id in the URL', async () => {
    await renderPage(page, { path: '/computers/servers' });
    await userEvent.click(await rowOf(SERVER.display_name));
    const d = await screen.findByRole('dialog', { name: SERVER.display_name });
    expect(d).toBeInTheDocument();
    expect(window.location.href).not.toContain(SERVER.id);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  // The rental's Status fact, as read in the panel.
  const statusOf = (d: HTMLElement) => [...d.querySelectorAll('dt')].find((x) => x.textContent === sd['sd.status'])?.nextElementSibling?.textContent;
  it('with rental history, each rental opens its own panel, not always the active one', async () => {
    await renderPage(page, { path: '/computers/servers', state: 'rentalHistory' });
    const row = await rowOf(SERVER.display_name);
    await userEvent.click(row);
    expect(statusOf(await screen.findByRole('dialog', { name: SERVER.display_name }))).toBe(sd['sd.status.active']);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(within(row).getByRole('button', { name: /Rental history/i }));
    await userEvent.click(within(row).getByRole('button', { name: /Rental 1/i }));
    const d = await screen.findByRole('dialog', { name: /^Dedicated · Singapore/ });
    expect(statusOf(d)).toBe(sd['sd.status.expired']);
    expect(d).not.toHaveTextContent(SERVER.display_name);
  });

  it('the computers link in the row goes to the list instead of opening the panel', async () => {
    await renderPage(page, { path: '/computers/servers' });
    const link = within(await rowOf(SERVER.display_name)).getByRole('link', { name: /computers?\b/i });
    expect(link.getAttribute('href')).toContain(`server=${SERVER.id}`);
    await userEvent.click(link);
    await new Promise((r) => setTimeout(r, 200));
    expect(screen.queryByRole('dialog', { name: SERVER.display_name })).toBeNull();
  });
});
