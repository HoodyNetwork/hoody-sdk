// Vitest: a done Clear shows in place (the list empties); no toast says it. And it removes only what the dialog counted: the
// press reads the vault first, and one that changed, or cannot be read, loses nothing.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { showToast } from '@kit';
import page from './page';
import strings from './strings.en.json';
import { REALM_A, fixtureAdd, importScript, requestLog, resetFixtureVaults } from './fixtures';
import { resetChanges } from '@core/changes';

vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: vi.fn() }));

beforeEach(() => {
  resetChanges();
  resetFixtureVaults();
  requestLog.length = 0;
  vi.stubGlobal('isSecureContext', true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(showToast).mockClear();
});

describe('Clear vault', () => {
  it('done: the list empties in place, with no toast', async () => {
    await renderPage(page, { path: '/vault' });
    const tb = await screen.findByRole('table', { name: strings.title });
    await within(tb).findByRole('row', { name: /github-token/ });
    await userEvent.click(await screen.findByRole('button', { name: strings['action.more'] }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['action.clear'] }));
    const dlg = await screen.findByRole('alertdialog');
    await userEvent.type(within(dlg).getByRole('textbox'), 'Personal');
    await userEvent.click(within(dlg).getByRole('button', { name: strings['clear.confirm'] }));
    await waitFor(() => expect(requestLog.filter((r) => r.method === 'DELETE' && r.path === '/vault')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('row', { name: /github-token/ })).toBeNull(), { timeout: 8000 });
    expect(vi.mocked(showToast).mock.calls.map((c) => c[0].title)).not.toContain(strings['done.cleared']);
    expect(vi.mocked(showToast)).not.toHaveBeenCalled();
  });

  const clears = () => requestLog.filter((r) => r.method === 'DELETE' && r.path === '/vault');
  /** Opens Clear vault with the realm's name typed. */
  const armed = async () => {
    await renderPage(page, { path: '/vault', state: 'import' });
    await within(await screen.findByRole('table', { name: strings.title })).findByRole('row', { name: /github-token/ });
    await userEvent.click(await screen.findByRole('button', { name: strings['action.more'] }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['action.clear'] }));
    const dlg = await screen.findByRole('alertdialog');
    expect(dlg).toHaveTextContent('3 entries are removed.');
    await userEvent.type(within(dlg).getByRole('textbox'), 'Personal');
    return dlg;
  };

  it('an entry was added elsewhere since the page read its list: the press removes nothing and shows the new count, the next one clears', async () => {
    const dlg = await armed();
    fixtureAdd('import', REALM_A, 'added-elsewhere', 'fixture-added');
    await userEvent.click(within(dlg).getByRole('button', { name: strings['clear.confirm'] }));
    await waitFor(() => expect(dlg).toHaveTextContent(strings['clear.changed']), { timeout: 8000 });
    expect(dlg).toHaveTextContent('4 entries are removed.');
    expect(clears()).toEqual([]);
    // The page behind reads its list again too: whoever cancels now sees the entry, and the next opening counts it.
    expect(await screen.findByRole('row', { name: /added-elsewhere/, hidden: true }, { timeout: 8000 })).toBeInTheDocument();
    const again = within(dlg).getByRole('button', { name: strings['clear.confirm'] });
    await waitFor(() => expect(again).toBeEnabled());
    await userEvent.click(again);
    await waitFor(() => expect(clears()).toHaveLength(1), { timeout: 8000 });
  });

  it('the vault cannot be read at the press: nothing is removed, and the dialog says so', async () => {
    const dlg = await armed();
    importScript.list = () => ({ status: 503, body: { statusCode: 503, error: 'Service Unavailable' } });
    await userEvent.click(within(dlg).getByRole('button', { name: strings['clear.confirm'] }));
    await waitFor(() => expect(dlg).toHaveTextContent(strings['clear.unread']), { timeout: 8000 });
    expect(dlg).toHaveTextContent('3 entries are removed.');
    expect(clears()).toEqual([]);
  });
});
