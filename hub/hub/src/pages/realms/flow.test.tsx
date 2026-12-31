// New realm is one window over the list of realms: name and colour, then empty or with computers. Its address opens it,
// Cancel goes back to the list and sends nothing, and what was typed is asked about before it is thrown away.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { realmSends, resetRealmsWorld } from './fixtures';
import { formWindow, named, nameField, T } from './new-realm.testkit';
import page from './page';
import strings from './strings.en.json';

beforeEach(() => resetRealmsWorld());
const puts = () => realmSends.filter((x) => x.method === 'PUT');

describe('New realm is one window', () => {
  it('holds the name, the colour and what the realm starts with; the computers show only when asked for', async () => {
    await renderPage(page, { path: '/realms/new' });
    const win = within(await formWindow());
    expect(win.getByLabelText(strings['name.label'])).toBeInTheDocument();
    expect(win.getByRole('radiogroup', { name: strings['color.label'] })).toBeInTheDocument();
    expect(win.getByRole('radio', { name: new RegExp(strings['new.empty']) })).toBeChecked();
    expect(win.queryByRole('button', { name: new RegExp(strings['summary.computers']) })).toBeNull();
    await userEvent.click(win.getByRole('radio', { name: new RegExp(strings['new.with']) }));
    expect(await win.findByRole('button', { name: new RegExp(strings['summary.computers']) }, { timeout: T })).toBeInTheDocument();
  });

  it('opens from the list, and Cancel leads back to it; nothing was sent', async () => {
    const { router } = await renderPage(page, { path: '/realms' });
    await userEvent.click(await screen.findByRole('button', { name: strings.title }, { timeout: T }));
    const win = within(await formWindow());
    expect(router.state.location.pathname).toBe('/realms/new');
    await userEvent.click(win.getByRole('button', { name: /^cancel$/i }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/realms'), { timeout: T });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: T });
    expect(puts()).toHaveLength(0);
  });

  it('with computers chosen as the start, Create waits until one is picked and says so', async () => {
    await renderPage(page, { path: '/realms/new' });
    await named('Studio');
    const win = within(await formWindow());
    await userEvent.click(win.getByRole('radio', { name: new RegExp(strings['new.with']) }));
    await waitFor(() => expect(win.getByRole('button', { name: new RegExp(`^${strings.create}`) })).toHaveAttribute('aria-disabled', 'true'), { timeout: T });
    expect(document.body.textContent).toContain(strings['new.pickOne']);
    expect(puts()).toHaveLength(0);
  });

  it('an old link to a later step opens the same window, empty', async () => {
    await renderPage(page, { path: '/realms/new?step=review' });
    expect(await nameField()).toHaveValue('');
    expect(puts()).toHaveLength(0);
  });
});
