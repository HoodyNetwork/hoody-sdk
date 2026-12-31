// The head of a terminal says which shell runs in it and which folder it is in. Another shell asks first and stands chosen in the
// question; a terminal opened in a folder starts there; one that shows another machine over ssh has neither field.
import { useMemo, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { links, programViewPath } from './links';
import { bash1At, resetFixtureSessions } from './fixtures';
import page from './page';
import { resetShellChanges } from './parts/ShellDialog';
import fields from './parts/terminalPick.strings.en.json';
import { startIn, startOf } from './shownTerminal';
import strings from './strings.en.json';

// The sample computers of this page list no folders: here the home folder holds orbit.
vi.mock('../files/shares/folderReads', async (original) => ({
  ...(await original<object>()),
  useTargetFolderReads: () => {
    const [dir, want] = useState<string | null>(null);
    return useMemo(() => ({ dir, entries: dir === 'home/user/' ? [{ name: 'orbit', dir: true }] : [], reading: false, failed: false, want }), [dir]);
  },
}));

const view = (session: number) => programViewPath({ handle: 'atlas.00a1', program: 'terminal', session });
const open = (session: number, state?: string) => renderPage(page, { path: view(session), ...(state ? { state } : {}) });
const shell = () => screen.findByRole('button', { name: new RegExp(`${fields.shell}$`) }, { timeout: 8000 });
const folder = () => screen.findByRole('button', { name: new RegExp(fields.elsewhere) }, { timeout: 8000 });

beforeEach(() => { resetFixtureSessions(); resetShellChanges(); startIn('', ''); });

describe('the shell and the folder in a terminal’s head', () => {
  it('stand beside the terminal’s number, as the computer says them', async () => {
    expect(links.board).toBeTruthy();
    await open(1);
    expect(await shell()).toHaveTextContent('bash');
    expect(await folder()).toHaveTextContent('orbit');
    expect(within(await folder()).getByTitle('/home/user/orbit')).toBeInTheDocument();
  }, 30000);

  it('call the home folder ~, as the prompt does', async () => {
    bash1At.folder = '/home/user';
    await open(1);
    expect(await folder()).toHaveTextContent('~');
    expect(await folder()).not.toHaveTextContent('user');
  }, 30000);

  it('another shell asks first, already chosen; Cancel leaves the terminal as it is', async () => {
    await open(1);
    await userEvent.click(await shell());
    await userEvent.click(await screen.findByRole('option', { name: 'zsh' }));
    const ask = await screen.findByRole('dialog', { name: strings['shell.title'].replace('{{name}}', 'terminal-1') });
    expect(await within(ask).findByRole('radio', { name: 'zsh' })).toBeChecked();
    expect(ask).toHaveTextContent('This ends everything running in terminal-1');
    await userEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await shell()).toHaveTextContent('bash');
  }, 30000);

  it('a new terminal also opens in the folder this one is in', async () => {
    const r = await open(1);
    const was = r.router.state.location.pathname;
    await userEvent.click(await folder());
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${fields.new} .*orbit`) }, { timeout: 8000 }));
    await waitFor(() => expect(r.router.state.location.pathname).not.toBe(was), { timeout: 8000 });
    expect(startOf(r.router.state.location.pathname)).toBe('/home/user/orbit');
  }, 30000);

  it('a terminal opened in a folder starts there, and only that one', async () => {
    startIn(view(2), '/srv/app');
    expect(startOf(view(3))).toBeNull();
    await open(2);
    await waitFor(() => expect(new URL(document.querySelector('iframe')!.src).searchParams.get('cwd')).toBe('/srv/app'), { timeout: 8000 });
  }, 30000);
});
