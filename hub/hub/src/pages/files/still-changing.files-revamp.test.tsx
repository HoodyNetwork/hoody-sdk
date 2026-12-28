// A file that is still being written (a log) is another size at every press. The first press says so and sends nothing; a second
// one, asked for in so many words, goes by its name and its kind alone. A copy leaves the file as it is, so it asks nothing.
// drawn: the second press only shows in the drawn dialog
import { computerHandle, fixtureWorld } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { matchOf } from './data';
import { addFile, removeItem, resetFiles, sentChanges } from './fixtures';
import page from './page';

const HANDLE = computerHandle(fixtureWorld.computers.find((c) => c.name === 'atlas')!);
const HOME = `/files?a=${HANDLE}&ap=%2Fhome%2Fada`;
const TWO = `${HOME}&panes=two&b=${HANDLE}&bp=%2Ftmp`;
const LOG = '/home/ada/notes.txt';
const SINCE = /It changed since you chose it, so nothing was sent/;
/** The second press, in the words of each dialog. */
const ANYWAY = /as it is now/i;

let size = 1_000;
beforeEach(() => { size = 1_000; resetFiles(); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

/** Something writes to it: the same file, longer. */
const grows = () => { size += 100; removeItem(LOG); addFile(LOG, size); };
const row = async (name: string) => (await screen.findByText(name, { selector: 'span' }, { timeout: 10_000 })).closest<HTMLElement>('tr, [role=row]')!;
const choose = async (name: string, action: RegExp) => {
  await userEvent.click(within(await row(name)).getAllByRole('button').at(-1)!);
  await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: action }));
};
const press = async (name: string | RegExp) => {
  const b = await screen.findByRole('button', { name }, { timeout: 5_000 });
  await waitFor(() => expect(b).toBeEnabled(), { timeout: 5_000 });
  await waitFor(() => expect(b).not.toHaveAttribute('aria-disabled', 'true'), { timeout: 5_000 });
  await userEvent.click(b);
};
const refused = async () => {
  expect(await screen.findByText(SINCE, {}, { timeout: 5_000 })).toBeInTheDocument();
  expect(sentChanges).toEqual([]);
};

describe('a file that keeps growing', () => {
  it('Delete: refused once, then deleted as it is now', async () => {
    await renderPage(page, { state: 'placesFive', path: HOME });
    await choose('notes.txt', /^Delete/);
    await screen.findByRole('button', { name: 'Delete' });
    grows();
    await press('Delete');
    await refused();
    grows();
    await press(ANYWAY);
    await waitFor(() => expect(sentChanges).toEqual([`delete:${LOG}`]), { timeout: 5_000 });
  }, 30_000);

  it('Rename: the same', async () => {
    await renderPage(page, { state: 'placesFive', path: HOME });
    await choose('notes.txt', /^Rename/);
    const name = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'old.txt');
    grows();
    await press('Rename');
    await refused();
    grows();
    await press(ANYWAY);
    await waitFor(() => expect(sentChanges).toHaveLength(1), { timeout: 5_000 });
    expect(sentChanges[0]).toContain(LOG);
  }, 30_000);

  it('Move: the same', async () => {
    await renderPage(page, { state: 'placesFive', path: TWO });
    await choose('notes.txt', /^Move to/);
    await screen.findByRole('dialog');
    grows();
    await press('Move');
    await refused();
    grows();
    await press(ANYWAY);
    await waitFor(() => expect(sentChanges).toHaveLength(1), { timeout: 5_000 });
    expect(sentChanges[0]).toMatch(/^move:\/home\/ada\/notes\.txt>/);
  }, 30_000);

  it('Copy: nothing is asked, it is copied at the first press', async () => {
    await renderPage(page, { state: 'placesFive', path: TWO });
    await choose('notes.txt', /^Copy to/);
    await screen.findByRole('dialog');
    grows();
    await press('Copy');
    await waitFor(() => expect(sentChanges).toHaveLength(1), { timeout: 5_000 });
    expect(sentChanges[0]).toMatch(/^copy:\/home\/ada\/notes\.txt>/);
    expect(screen.queryByText(SINCE)).toBeNull();
  }, 30_000);
});

describe('several files, one of them still growing', () => {
  const PICK = ['photo-001.jpg', 'photo-002.jpg', 'photo-003.jpg'];
  const NOW = /as it is now, then the rest/i;
  const pick = async (path: string, names: readonly string[] = PICK) => {
    await renderPage(page, { state: 'placesFive', path });
    for (const name of names) await userEvent.click(within(await row(name)).getByRole('checkbox'));
  };
  const change = (size: number) => { removeItem('/srv/media/photo-002.jpg'); addFile('/srv/media/photo-002.jpg', size); };

  it('Delete selected: the second press goes on from it, and nothing is sent twice', async () => {
    await pick(`/files?a=${HANDLE}&ap=%2Fsrv%2Fmedia`);
    await press('Delete selected');
    const ask = await screen.findByRole('textbox', { name: /^Type .* to confirm/ }).catch(() => null);
    if (ask) await userEvent.type(ask, /^Type (.*) to confirm/.exec((ask.closest('div')?.parentElement?.textContent ?? '').replace(/[\u2066-\u2069]/g, ''))![1]!);
    change(9);
    await press('Delete');
    expect(await screen.findByText(SINCE, {}, { timeout: 5_000 })).toBeInTheDocument();
    expect(sentChanges).toEqual(['delete:/srv/media/photo-001.jpg']);
    // The one that changed was not sent either: two are left.
    expect(screen.getByRole('alertdialog').textContent).toMatch(/2 more were not sent/);
    change(10);
    await press(NOW);
    await waitFor(() => expect(sentChanges).toEqual(PICK.map((n) => `delete:/srv/media/${n}`)), { timeout: 5_000 });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  }, 40_000);

  it('of five, the second grew and the fourth was replaced: the second press stops at the fourth without sending it', async () => {
    const five = [1, 2, 3, 4, 5].map((n) => `photo-00${n}.jpg`);
    await pick(`/files?a=${HANDLE}&ap=%2Fsrv%2Fmedia`, five);
    await press('Delete selected');
    const ask = await screen.findByRole('textbox', { name: /^Type .* to confirm/ }).catch(() => null);
    if (ask) await userEvent.type(ask, /^Type (.*) to confirm/.exec((ask.closest('div')?.parentElement?.textContent ?? '').replace(/[\u2066-\u2069]/g, ''))![1]!);
    change(9);
    removeItem('/srv/media/photo-004.jpg');
    addFile('/srv/media/photo-004.jpg', 77);
    await press('Delete');
    expect(await screen.findByText(SINCE, {}, { timeout: 5_000 })).toBeInTheDocument();
    await press(NOW);
    // Stopped again, at the fourth: only a press of its own takes it.
    await waitFor(() => expect(sentChanges).toHaveLength(3), { timeout: 5_000 });
    expect(await screen.findByText(SINCE, {}, { timeout: 5_000 })).toBeInTheDocument();
    expect(sentChanges).toEqual(five.slice(0, 3).map((n) => `delete:/srv/media/${n}`));
    await press(NOW);
    await waitFor(() => expect(sentChanges).toEqual(five.map((n) => `delete:/srv/media/${n}`)), { timeout: 5_000 });
  }, 40_000);

  it('Move selected: the same', async () => {
    await renderPage(page, { state: 'placesFive', path: TWO });
    for (const name of ['notes.txt', 'report.pdf']) await userEvent.click(within(await row(name)).getByRole('checkbox'));
    await press(/^Move/);
    await screen.findByRole('dialog');
    grows();
    await press('Move');
    await screen.findByText(new RegExp(SINCE.source), {}, { timeout: 5_000 });
    const sent = sentChanges.length;
    grows();
    await press(/as it is now/i);
    await waitFor(() => expect(sentChanges.map((x) => x.split('>')[0]).sort()).toEqual(['move:/home/ada/notes.txt', 'move:/home/ada/report.pdf']), { timeout: 5_000 });
    expect(sent).toBeLessThan(2);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  }, 40_000);
});

describe('what is compared', () => {
  const mounts = { items: [{ path: '/home/ada/drive', label: 'Drive' }], complete: true } as never;
  it('leaves out the date of a folder in a storage only', () => {
    expect(matchOf(true, '/home/ada/drive/a', mounts)).toBe('undated');
    expect(matchOf(false, '/home/ada/drive/a', mounts)).toBeUndefined();
    expect(matchOf(true, '/home/ada/a', mounts)).toBeUndefined();
    expect(matchOf(true, undefined, mounts)).toBeUndefined();
  });
});

describe('the second press', () => {
  it('sends nothing when the file is gone meanwhile', async () => {
    await renderPage(page, { state: 'placesFive', path: HOME });
    await choose('notes.txt', /^Delete/);
    await screen.findByRole('button', { name: 'Delete' });
    grows();
    await press('Delete');
    await refused();
    const again = await screen.findByRole('button', { name: ANYWAY }, { timeout: 5_000 });
    removeItem(LOG);
    const first = screen.getByText(SINCE);
    await userEvent.click(again);
    // The first answer goes while the file is looked for; the second one is its own.
    await waitFor(() => expect(first.isConnected).toBe(false), { timeout: 5_000 });
    await refused();
  }, 30_000);
});
