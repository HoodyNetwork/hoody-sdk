// Delete, Rename and Move are asked of what the person sees and sent to a path. Between the two the thing at that path may have
// become another one (another tab, a program). So its folder is read once more right before the send, and nothing is sent when what
// is there now is not what was chosen, or when that cannot be told.
// drawn: what a dialog says when the file changed after it was opened only shows on the drawn page
import { computerHandle, fixtureWorld } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addFile, failListingWhile, removeItem, resetFiles, sentChanges } from './fixtures';
import page from './page';

const HANDLE = computerHandle(fixtureWorld.computers.find((c) => c.name === 'atlas')!);
const HOME = `/files?a=${HANDLE}&ap=%2Fhome%2Fada`;
const SINCE = /It changed since you chose it, so nothing was sent/;

beforeEach(() => resetFiles());
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const plain = (s: string | null | undefined) => (s ?? '').replace(/[\u2066-\u2069]/g, '');
const row = async (name: string) => (await screen.findByText(name, { selector: 'span' }, { timeout: 10_000 })).closest<HTMLElement>('tr, [role=row]')!;
const act1 = async (name: string, action: RegExp) => {
  await userEvent.click(within(await row(name)).getAllByRole('button').at(-1)!);
  await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: action }));
};
/** Another file under the same name: other bytes, another size. */
const replace = (path: string, size: number) => { removeItem(path); addFile(path, size); };
const button = (name: string) => screen.findByRole('button', { name }, { timeout: 5_000 });
/** Presses it, after typing what the question asks to be typed (a folder, or more than one item). */
const press = async (name: string) => {
  const ask = screen.queryByRole('textbox', { name: /^Type .* to confirm/ });
  if (ask) await userEvent.type(ask, /^Type (.*) to confirm/.exec(plain(ask.closest('div')?.parentElement?.textContent))![1]!);
  const b = await button(name); await waitFor(() => expect(b).not.toHaveAttribute('aria-disabled', 'true')); await waitFor(() => expect(b).toBeEnabled()); await userEvent.click(b); };

describe.each([['the page', HOME], ['the page before', HOME.replace('/files?', '/files?files=old&')]])('%s', (_, path) => {
  it('Delete: another file under that name is not deleted, and the list shows it', async () => {
    await renderPage(page, { state: 'placesFive', path });
    await act1('report.pdf', /^Delete/);
    await button('Delete');
    replace('/home/ada/report.pdf', 77);
    await press('Delete');
    expect(await screen.findByText(SINCE, {}, { timeout: 5_000 })).toBeInTheDocument();
    expect(sentChanges).toEqual([]);
    await waitFor(async () => expect(plain((await row('report.pdf')).textContent)).toMatch(/77/));
  }, 30_000);

  it('Rename: the same', async () => {
    await renderPage(page, { state: 'placesFive', path });
    await act1('report.pdf', /^Rename/);
    const name = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'old.pdf');
    replace('/home/ada/report.pdf', 77);
    await press('Rename');
    expect(await screen.findByText(SINCE, {}, { timeout: 5_000 })).toBeInTheDocument();
    expect(sentChanges).toEqual([]);
  }, 30_000);
});

describe('what is there now', () => {
  it('is the same: it is deleted', async () => {
    await renderPage(page, { state: 'placesFive', path: HOME });
    await act1('report.pdf', /^Delete/);
    await press('Delete');
    await waitFor(() => expect(sentChanges).toEqual(['delete:/home/ada/report.pdf']));
    await waitFor(() => expect(screen.queryByText('report.pdf')).toBeNull());
  }, 30_000);

  it('is a file where a folder was: nothing is sent', async () => {
    await renderPage(page, { state: 'placesFive', path: HOME });
    await act1('projects', /^Delete/);
    await button('Delete');
    replace('/home/ada/projects', 5);
    await press('Delete');
    expect(await screen.findByText(SINCE, {}, { timeout: 5_000 })).toBeInTheDocument();
    expect(sentChanges).toEqual([]);
  }, 30_000);

  it('is gone, or can’t be read: nothing is sent, and it says which', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: HOME });
    await act1('report.pdf', /^Delete/);
    await button('Delete');
    const stop = failListingWhile('/home/ada');
    await press('Delete');
    expect(await screen.findByText(/could not be read again just now, so nothing was sent/, {}, { timeout: 5_000 })).toBeInTheDocument();
    expect(sentChanges).toEqual([]);
    stop();
    r.unmount();
    await renderPage(page, { state: 'placesFive', path: HOME });
    await act1('notes.txt', /^Delete/);
    await button('Delete');
    removeItem('/home/ada/notes.txt');
    await press('Delete');
    expect(await screen.findByText(SINCE, {}, { timeout: 5_000 })).toBeInTheDocument();
    expect(sentChanges).toEqual([]);
  }, 40_000);

  it('of several, the first are done and the one that changed stops the rest', async () => {
    await renderPage(page, { state: 'placesFive', path: `/files?a=${HANDLE}&ap=%2Fsrv%2Fmedia` });
    for (const name of ['photo-001.jpg', 'photo-002.jpg', 'photo-003.jpg']) await userEvent.click(within(await row(name)).getByRole('checkbox'));
    await userEvent.click(await button('Delete selected'));
    await button('Delete');
    replace('/srv/media/photo-002.jpg', 9);
    await press('Delete');
    expect(await screen.findByText(SINCE, {}, { timeout: 5_000 })).toBeInTheDocument();
    expect(sentChanges).toEqual(['delete:/srv/media/photo-001.jpg']);
  }, 40_000);

  it('Move to the other pane: the same', async () => {
    await renderPage(page, { state: 'placesFive', path: `${HOME}&panes=two&b=${HANDLE}&bp=%2Ftmp` });
    await act1('report.pdf', /^Move to/);
    const go = await screen.findByRole('dialog');
    replace('/home/ada/report.pdf', 77);
    const b = within(go).getByRole('button', { name: 'Move' });
    await waitFor(() => expect(b).toBeEnabled(), { timeout: 5_000 });
    await userEvent.click(b);
    expect(await screen.findByText(SINCE, {}, { timeout: 5_000 })).toBeInTheDocument();
    // It is where it was.
    expect(await row('report.pdf')).toBeInTheDocument();
  }, 30_000);
});
