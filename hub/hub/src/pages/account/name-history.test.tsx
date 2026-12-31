// Vitest: the display name change and the security history, in the page's fixture states.
import { bootFixtureCore } from '@core';
import { render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { Toaster } from '@kit';
import kitStrings from '@kit/strings.en.json';
import { beforeEach, describe, expect, it } from 'vitest';
import { historyEventKey, nameProblem } from './logic';
import { locks } from './parts/locks';
import page from './page';
import strings from './strings.en.json';

beforeEach(() => {
  bootFixtureCore();
  locks.clear();
});

async function openDialog(): Promise<HTMLElement> {
  return waitFor(() => {
    const d = document.querySelector<HTMLElement>('[role="dialog"], [role="alertdialog"]');
    if (!d) throw new Error('no open dialog');
    return d;
  });
}

describe('display name', () => {
  it('judges a name before it is sent: empty, too long and unchanged are refused', () => {
    expect(nameProblem('', 'Ada')).toBe('empty');
    expect(nameProblem('   ', 'Ada')).toBe('empty');
    expect(nameProblem('x'.repeat(101), 'Ada')).toBe('long');
    expect(nameProblem(' Ada ', 'Ada')).toBe('same');
    expect(nameProblem('Ada L.', 'Ada')).toBeNull();
    expect(nameProblem('x'.repeat(100), 'Ada')).toBeNull();
  });

  it('the profile row opens the name drawer, kept in the URL, with the current name filled in', async () => {
    const { router } = await renderPage(page, { path: '/account?section=profile' });
    await userEvent.click(await screen.findByRole('button', { name: strings['p.rename'] }, { timeout: 8000 }));
    const dialog = await openDialog();
    expect(router.state.location.search).toMatchObject({ sheet: 'name' });
    expect(within(dialog).getByLabelText(strings['p.alias'])).toHaveValue('Ada');
  });

  it('refuses an empty name with the field error and sends nothing', async () => {
    await renderPage(page, { state: 'rename-pending', path: '/account?sheet=name' });
    const dialog = await openDialog();
    const field = within(dialog).getByLabelText(strings['p.alias']);
    await userEvent.clear(field);
    await userEvent.click(within(dialog).getByRole('button', { name: strings['p.save'] }));
    expect(await within(dialog).findByText(strings['p.eEmpty'])).toBeInTheDocument();
    // Nothing went out: the pending fixture would have locked the drawer.
    expect(within(dialog).queryByRole('button', { name: strings['check.again'] })).not.toBeInTheDocument();
  });

  it('a saved name closes the drawer and says so in a toast with Undo', async () => {
    render(<Toaster />);
    const { router } = await renderPage(page, { path: '/account?sheet=name' });
    const dialog = await openDialog();
    const field = within(dialog).getByLabelText(strings['p.alias']);
    await userEvent.clear(field);
    await userEvent.type(field, 'Ada L.');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['p.save'] }));
    expect(await screen.findByText(strings['p.renamed'].replace('{{name}}', 'Ada L.'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['p.undo'] })).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.search).not.toMatchObject({ sheet: 'name' }));
  });

  it('confirms a first display name without offering to restore an empty one', async () => {
    await renderPage(page, { state: 'unverified', path: '/account?sheet=name' });
    const dialog = await openDialog();
    const field = within(dialog).getByLabelText(strings['p.alias']);
    expect(field).toHaveValue('');
    await userEvent.type(field, 'Morgan');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['p.save'] }));
    expect(await screen.findByText(strings['p.renamed'].replace('{{name}}', 'Morgan'))).toBeVisible();
    expect(screen.queryByRole('button', { name: strings['p.undo'] })).toBeNull();
  });

  it('a change whose outcome is unknown locks the drawer to Check again (never sent twice)', async () => {
    await renderPage(page, { state: 'rename-pending', path: '/account?sheet=name' });
    const dialog = await openDialog();
    const field = within(dialog).getByLabelText(strings['p.alias']);
    await userEvent.clear(field);
    await userEvent.type(field, 'Ada L.');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['p.save'] }));
    expect(await within(dialog).findByRole('button', { name: strings['check.again'] })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: strings['p.save'] })).not.toBeInTheDocument();
    expect(within(dialog).getByText(kitStrings['outcome.pending.title'])).toBeInTheDocument();
  });

  it('a refused change says so and keeps the drawer open', async () => {
    await renderPage(page, { state: 'rename-failed', path: '/account?sheet=name' });
    const dialog = await openDialog();
    const field = within(dialog).getByLabelText(strings['p.alias']);
    await userEvent.clear(field);
    await userEvent.type(field, 'Ada L.');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['p.save'] }));
    expect(await within(dialog).findByText(strings['err.generic'])).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: strings['p.save'] })).toBeInTheDocument();
  });

  it('a suspended account gets no name drawer from a link', async () => {
    await renderPage(page, { state: 'suspended', path: '/account?sheet=name' });
    expect(await screen.findByText(strings['suspended.title'])).toBeInTheDocument();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe('security history', () => {
  it('names the events it knows and shows unknown ones as plain text', () => {
    expect(historyEventKey('login')).toBe('h.e.login');
    expect(historyEventKey('login_failed')).toBe('h.e.login_failed');
    expect(historyEventKey('otp_disabled')).toBe('h.e.otp_disabled');
    expect(historyEventKey('something_new')).toBeNull();
  });

  it('lists the sign-ins with where they came from', async () => {
    await renderPage(page, { path: '/account?section=history' });
    const table = await screen.findByRole('table', { name: strings['h.title'] }, { timeout: 8000 });
    const rows = within(table).getAllByRole('row');
    expect(rows.length).toBeGreaterThan(3);
    expect(within(table).getAllByText(strings['h.e.login']).length).toBeGreaterThan(0);
    const sgRow = within(table).getAllByText(/203\.0\.113\.24/)[0]!.closest('tr') as HTMLElement;
    expect(sgRow).toHaveTextContent('🇸🇬');
    expect(sgRow).toHaveTextContent('Singapore');
    expect(sgRow.textContent).not.toContain('· 🇸🇬');
    // Sign-ins only by default: no refused attempt is mixed in.
    expect(within(table).queryByText(strings['h.e.login_failed'])).not.toBeInTheDocument();
  });

  it('Everything adds refused attempts and other security events, refused ones marked', async () => {
    await renderPage(page, { path: '/account?history=all' });
    const table = await screen.findByRole('table', { name: strings['h.title'] }, { timeout: 8000 });
    expect((await within(table).findAllByText(strings['h.e.login_failed'])).length).toBeGreaterThan(0);
    // A refused row whose words already say refused carries the warning mark on those words: refused is said once.
    for (const cell of within(table).getAllByText(strings['h.e.login_failed'])) {
      expect(cell.closest('[class*="pill"]')?.className).toMatch(/warn/);
      expect(within(cell.closest('tr') as HTMLElement).queryByText(strings['h.refused'])).toBeNull();
    }
    const section = screen.getByRole('region', { name: strings['h.title'] });
    await userEvent.click(within(section).getByRole('button', { name: 'Show more' }));
    expect(await within(table).findByText(strings['h.e.otp_enabled'])).toBeInTheDocument();
    // An event name the page does not know shows as its cleaned text, capitalised like the rest, never dropped.
    expect(within(table).getByText('Backup code used')).toBeInTheDocument();
  });

  it('a country the server could not place shows as unknown, never as a place', async () => {
    await renderPage(page, { path: '/account?history=all' });
    const table = await screen.findByRole('table', { name: strings['h.title'] }, { timeout: 8000 });
    expect(within(table).getAllByText(new RegExp(strings['h.noCountry'])).length).toBeGreaterThan(0);
  });

  it('an empty history says so', async () => {
    await renderPage(page, { state: 'history-empty', path: '/account?section=history' });
    expect(await screen.findByText(strings['h.none'], {}, { timeout: 8000 })).toBeInTheDocument();
  });

  it('a history that cannot be read offers a retry and the rest of the page still shows', async () => {
    await renderPage(page, { state: 'history-error', path: '/account?section=history' });
    const table = await screen.findByRole('table', { name: strings['h.title'] }, { timeout: 8000 });
    expect(table).toBeInTheDocument();
    expect(await screen.findByText('ada@example.com')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /try again|retry/i }).length).toBeGreaterThan(0);
  });

  it('a suspended account keeps the history section (the API serves it to a suspended account), and none of the settings', async () => {
    await renderPage(page, { state: 'suspended' });
    expect(await screen.findByText(strings['suspended.title'])).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: strings['h.title'] }, { timeout: 8000 })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: strings['s.title'] })).toBeInTheDocument();
    expect((await screen.findAllByText(strings['h.e.login'], undefined, { timeout: 8000 })).length).toBeGreaterThan(0);
    for (const k of ['p.title', 'mail.title'] as const) expect(screen.queryByRole('heading', { name: strings[k] })).toBeNull();
    for (const id of ['password', 'two-step', 'passcode']) expect(document.querySelector(`[data-place="${id}"]`), id).toBeNull();
  });
});
