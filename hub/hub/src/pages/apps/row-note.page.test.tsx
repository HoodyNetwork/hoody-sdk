// Vitest: a step pressed in the row of an opened app and refused is said in that row, not only in the app's own view.
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import page from './page';
import { ops } from './parts/ops';
import way from './shelf/NoteWay.strings.en.json';

const wait = { timeout: 12_000 };

describe('the rows of opened apps', () => {
  beforeEach(() => ops.reset());

  it('a stop that was refused is said in the row it was pressed in, and in no other', async () => {
    await renderPage(page, { state: 'stop-failed', path: '/apps?app=opened' });
    await userEvent.click(await screen.findByRole('button', { name: 'More for JupyterLab' }, wait));
    await userEvent.click(await screen.findByRole('menuitem', { name: /^Stop JupyterLab/ }, wait));
    await userEvent.click(within(await screen.findByRole('alertdialog', undefined, wait)).getByRole('button', { name: 'Stop' }));
    const said = await screen.findAllByText("Didn't stop. Try again.", undefined, wait);
    expect(said).toHaveLength(1);
    expect(within(said[0]!.closest('li')!).getByRole('button', { name: 'More for JupyterLab' })).toBeInTheDocument();
    // The app ended by itself meanwhile: the note would contradict the state beside it.
    act(() => ops.patch('a1b2c3', { state: 'stopped' }));
    expect(screen.queryByText("Didn't stop. Try again.")).toBeNull();
  }, 40_000);

  it('a refused stop does not take the place of the note about a start still reserved', async () => {
    await renderPage(page, { state: 'stop-failed', path: '/apps?app=opened' });
    await screen.findByRole('button', { name: 'More for JupyterLab' }, wait);
    act(() => ops.patch('a1b2c3', { note: 'restartKept' }));
    await userEvent.click(screen.getByRole('button', { name: 'More for JupyterLab' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /^Stop JupyterLab/ }, wait));
    await userEvent.click(within(await screen.findByRole('alertdialog', undefined, wait)).getByRole('button', { name: 'Stop' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), wait);
    expect(ops.get().patches.get('a1b2c3')).toMatchObject({ note: 'restartKept' });
    expect(screen.getByText(/the new start it reserved couldn't be cleared/)).toBeInTheDocument();
  }, 40_000);

  it('a note that asks for a check goes once the state is known; a failed restart is still said', async () => {
    await renderPage(page, { state: 'stop-failed', path: '/apps?app=opened' });
    await screen.findByRole('button', { name: 'More for JupyterLab' }, wait);
    act(() => ops.patch('a1b2c3', { state: 'unknown', code: 'start_unconfirmed', note: 'restartFailedUnknown' }));
    expect(screen.getByText(/whether it is running is still unknown/)).toBeInTheDocument();
    act(() => ops.patch('a1b2c3', { state: 'running', code: '' }));
    expect(screen.queryByText(/still unknown/)).toBeNull();
    expect(screen.getByText("Didn't restart. Try again.")).toBeInTheDocument();
  }, 40_000);

  it('a restart held back or not confirmed loses its check once the state is known, and an ended app says neither', async () => {
    await renderPage(page, { state: 'stop-failed', path: '/apps?app=opened' });
    await screen.findByRole('button', { name: 'More for JupyterLab' }, wait);
    for (const [note, words] of [['restartHeld', /so it wasn't restarted/], ['restartUnconfirmed', /the stop couldn't be confirmed/]] as const) {
      act(() => ops.patch('a1b2c3', { state: 'unknown', code: 'start_unconfirmed', note }));
      expect(screen.getByText(words)).toBeInTheDocument();
      act(() => ops.patch('a1b2c3', { state: 'running', code: '' }));
      expect(screen.queryByText(words)).toBeNull();
      expect(screen.getByText("Didn't restart. Try again.")).toBeInTheDocument();
      act(() => ops.patch('a1b2c3', { state: 'stopped' }));
      expect(screen.queryByText("Didn't restart. Try again.")).toBeNull();
    }
    act(() => ops.patch('a1b2c3', { note: 'restartRefused' }));
    expect(screen.queryByText(/nothing was stopped/)).toBeNull();
    act(() => ops.patch('a1b2c3', { state: 'running' }));
    expect(screen.getByText(/nothing was stopped/)).toBeInTheDocument();
  }, 40_000);

  it('the place of the words is there before them, so a screen reader reads them', async () => {
    await renderPage(page, { state: 'stop-failed', path: '/apps?app=opened' });
    const row = (await screen.findByRole('button', { name: 'More for JupyterLab' }, wait)).closest('li')!;
    const place = within(row).getByRole('status');
    expect(place).toBeEmptyDOMElement();
    act(() => ops.patch('a1b2c3', { note: 'stopFailed' }));
    expect(within(row).getByRole('status')).toBe(place);
    expect(place).toHaveTextContent("Didn't stop. Try again.");
  }, 40_000);

  it('a start still reserved: Files, where it is removed, stands behind the words, in the row and in the app\'s own view', async () => {
    const r = await renderPage(page, { state: 'stop-failed', path: '/apps?app=opened' });
    const row = (await screen.findByRole('button', { name: 'More for JupyterLab' }, wait)).closest('li')!;
    expect(within(row).queryByRole('button', { name: way.files })).toBeNull();
    act(() => ops.patch('a1b2c3', { note: 'restartKept' }));
    await userEvent.click(within(row).getByRole('button', { name: way.files }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/files'), wait);
    cleanup();
    await renderPage(page, { state: 'stop-failed', path: '/apps?app=run%3Aa1b2c3' });
    expect(await screen.findByText(/the new start it reserved couldn't be cleared/, undefined, wait)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: way.files })).toBeInTheDocument();
  }, 40_000);

  it('a key that may no longer start programs: signing in with the account begins with Sign out, right there', async () => {
    const signOut = vi.fn();
    await renderPage(page, { state: 'stop-failed', path: '/apps?app=opened', shell: { realms: [], realmId: 'all', computers: [], signOut } });
    const row = (await screen.findByRole('button', { name: 'More for JupyterLab' }, wait)).closest('li')!;
    act(() => ops.patch('a1b2c3', { note: 'stopFailed' }));
    expect(within(row).queryByRole('button', { name: way.signOut })).toBeNull();
    act(() => ops.patch('a1b2c3', { note: 'execOff' }));
    await userEvent.click(within(row).getByRole('button', { name: way.signOut }));
    expect(signOut).toHaveBeenCalledTimes(1);
  }, 40_000);

  it('an app started again says nothing about an older press', async () => {
    await renderPage(page, { state: 'stop-failed', path: '/apps?app=opened' });
    await screen.findByRole('button', { name: 'More for JupyterLab' }, wait);
    act(() => ops.patch('a1b2c3', { state: 'exited', exitCode: 1, note: 'execOff' }));
    const row = () => screen.getByRole('button', { name: 'More for JupyterLab' }).closest('li')!;
    expect(within(row()).getByRole('status')).toHaveTextContent(/This key can no longer start programs/);
    await userEvent.click(within(row()).getByRole('button', { name: /again/i }));
    await waitFor(() => expect(ops.get().patches.get('a1b2c3')?.note).toBeUndefined(), wait);
  }, 40_000);

  it('a start still reserved is said again after Remove and Undo', async () => {
    await renderPage(page, { state: 'stop-failed', path: '/apps?app=opened' });
    await screen.findByRole('button', { name: 'More for JupyterLab' }, wait);
    act(() => ops.patch('a1b2c3', { note: 'restartKept' }));
    await userEvent.click(screen.getByRole('button', { name: 'More for JupyterLab' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /^Remove from the list/ }, wait));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'More for JupyterLab' })).toBeNull(), wait);
    act(() => ops.unforget('a1b2c3'));
    expect(await screen.findByText(/the new start it reserved couldn't be cleared/, undefined, wait)).toBeInTheDocument();
  }, 40_000);

  it('Remove, then Undo brings the row back without an older note', async () => {
    await renderPage(page, { state: 'stop-failed', path: '/apps?app=opened' });
    await screen.findByRole('button', { name: 'More for JupyterLab' }, wait);
    act(() => ops.patch('a1b2c3', { note: 'stopFailed' }));
    await userEvent.click(screen.getByRole('button', { name: 'More for JupyterLab' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /^Remove from the list/ }, wait));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'More for JupyterLab' })).toBeNull(), wait);
    // What the toast's Undo does (the toast stands outside the page).
    act(() => ops.unforget('a1b2c3'));
    expect(await screen.findByRole('button', { name: 'More for JupyterLab' }, wait)).toBeInTheDocument();
    expect(screen.queryByText("Didn't stop. Try again.")).toBeNull();
  }, 40_000);
});
