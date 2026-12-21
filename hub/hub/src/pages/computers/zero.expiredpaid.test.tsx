// Vitest: the Computers zero state of an account with an expired computer from an ended rental and a live paid plan.
// The plan's server takes a computer: the page offers Get a computer and the drawer opens on that server; it never
// says "Your access has ended" with Renew as the only way on. Without a live plan the expired state stays.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const T = 20000;

describe('computers zero state: an expired old server and a live paid plan', () => {
  it('offers Get a computer, which opens the drawer on the paid server; no Renew', async () => {
    await renderPage(page, { path: '/computers', state: 'paidOnlyExpired' });
    // The zero state first: while the list loads the page header carries a button with the same words.
    await screen.findByText(strings['zero.empty.title'], undefined, { timeout: T });
    const get = screen.getByRole('button', { name: strings['zero.empty.create'] });
    expect(screen.queryByText(strings['zero.expired.title'])).toBeNull();
    expect(screen.queryByRole('button', { name: strings['zero.expired.renew'] })).toBeNull();
    await userEvent.click(get);
    const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: T });
    await within(d).findAllByText(/Bright Lynx/, {}, { timeout: T });
    expect(within(d).queryByText(strings['create.noServers'])).toBeNull();
  }, 60000);

  it('control: no plan keeps the expired state with Renew', async () => {
    await renderPage(page, { path: '/computers', state: 'emptyExpired' });
    expect(await screen.findByText(strings['zero.expired.title'], {}, { timeout: T })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['zero.empty.create'] })).toBeNull();
  }, 60000);
});
