// Vitest: "Work in a folder" offers the agent's home by its path, and a pick belongs to the computer and realm it
// was made on: a switch while the dialog is open starts it over, so one computer's folder never opens on another.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, userEvent, waitFor } from '@app/testing';
import words from '@kit/pick/folder.strings.en.json';
import type { FoldersRead } from './data';
import { FolderDialog } from './Options';
import strings from './NewChat.strings.en.json';
import type * as LinksModule from '../../files/links';

// The folder field's reads go through the Files page's folder read; these fixtures read no computer.
vi.mock('../../files/links', async (orig) => ({
  ...(await orig<typeof LinksModule>()),
  useFolder: vi.fn(() => ({ data: undefined, dataUpdatedAt: 0, isPending: false, isError: false, isFetching: false, fetchStatus: 'idle', refetch: () => Promise.resolve({ isSuccess: false }) })),
}));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const read = (home: string | null): FoldersRead => ({ folders: ['/srv/data'], state: 'ok', retry: null, home });
const opened: string[] = [];
const dialog = (handle: string, home: string | null) => (
  <FolderDialog isOpen onOpenChange={() => {}} computer={handle} handle={handle} realm={R1} realmName="Work" folders={read(home)} onOpen={(h) => opened.push(h)} />
);
const field = () => screen.getByRole('button', { name: new RegExp(`${strings['folder.legend']}$`) });
const go = () => screen.getByRole('button', { name: strings['pickFolder.open'] });
/** Takes the home folder: its place in the chooser, then the chooser's button, which says its path. */
async function pickHome(path: string) {
  await userEvent.click(field());
  const home = await screen.findByRole('button', { name: words.home });
  // It leads to the home the agent reported, and the chooser stands there after the press.
  expect(home.title.replace(/\/$/, '')).toBe(path);
  await userEvent.click(home);
  expect(screen.getByRole('button', { name: words.home })).toHaveAttribute('aria-current', 'location');
  await userEvent.type(screen.getByRole('combobox'), path);
  await userEvent.click(screen.getAllByRole('button', { name: new RegExp(`^${words.choose} .*${path}$`) }).at(-1)!);
  await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull());
  expect(field()).toHaveTextContent(path);
}

describe('Work in a folder: the home folder and a computer switch', () => {
  it('offers the reported home, shows it by its path and opens its folder page', async () => {
    opened.length = 0;
    render(dialog('atlas', '/home/ada'));
    expect(go(), 'nothing is chosen yet').toBeDisabled();
    await pickHome('/home/ada');
    await userEvent.click(go());
    expect(opened).toHaveLength(1);
    expect(opened[0]).toContain('computer=atlas');
  });

  it('a switch to another computer while open drops the pick: nothing of the first opens on the second', async () => {
    opened.length = 0;
    const r = render(dialog('atlas', '/home/ada'));
    await pickHome('/home/ada');
    expect(go()).toBeEnabled();
    r.rerender(dialog('bolt', null));
    expect(go()).toBeDisabled();
    expect(screen.queryByText(/\/home\/ada/)).toBeNull();
    expect(opened).toEqual([]);
  });

  it('switching away and back does not bring the pick back, even when the first computer\'s home is now unknown', async () => {
    opened.length = 0;
    const r = render(dialog('atlas', '/home/ada'));
    await pickHome('/home/ada');
    r.rerender(dialog('bolt', null));
    r.rerender(dialog('atlas', null));
    expect(go()).toBeDisabled();
    expect(screen.queryByText(/\/home\/ada/)).toBeNull();
    expect(opened).toEqual([]);
  });
});
