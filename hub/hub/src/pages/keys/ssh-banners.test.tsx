// Keys > SSH key banners: a Check again whose read fails says so (as the API keys tab does), and a banner that
// only reports (the save failed, or nothing was sent) can be hidden.
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';
import { openSshField, SSH_PATH } from './testSsh';

const KEY = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFakeFixtureKeyOnly0000000000000000000000000 a@b';

const saveKey = async (state: string, open: 'set' | 'replace') => {
  await renderPage(page, { state, path: SSH_PATH });
  await userEvent.click(await openSshField(open));
  await userEvent.paste(KEY);
  const save = open === 'set' ? strings['ssh.save'] : strings['ssh.saveReplace'];
  await userEvent.click(screen.getByRole('button', { name: save }));
};

describe('keys: SSH key banners', () => {
  it('a Check again whose read fails says it could not read the computer, and the change stays tracked', async () => {
    await saveKey('sshCheckReadFails', 'replace');
    await screen.findByText(strings['ssh.pendingTitle']);
    await userEvent.click(screen.getByRole('button', { name: strings['action.checkAgain'] }));
    const said = strings['op.readFailed'].replace('{{name}}', 'atlas');
    expect(await screen.findByText(said, {}, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByText(strings['ssh.pendingTitle'])).toBeInTheDocument();
  }, 40000);

  it('a link to the computer opens its window on the change that is still open: no box, no save, the way to check it', async () => {
    const { router } = await renderPage(page, { state: 'sshNonePending', path: SSH_PATH });
    await userEvent.click(await openSshField('set'));
    await userEvent.paste(KEY);
    await userEvent.click(screen.getByRole('button', { name: strings['ssh.save'] }));
    await screen.findByText(strings['ssh.pendingTitle']);
    const before = screen.getByRole('dialog', { name: strings['ssh.title'].replace('{{name}}', 'atlas') });
    await act(async () => {
      await router.navigate({ to: SSH_PATH as never, search: { computer: 'atlas.0000000000a1' } as never });
    });
    // The link's own window, not the one the change was sent from.
    await waitFor(() => expect(before).not.toBeInTheDocument(), { timeout: 8000 });
    const dialog = await screen.findByRole('dialog', { name: strings['ssh.title'].replace('{{name}}', 'atlas') }, { timeout: 8000 });
    // The read of the computer is through once its own buttons are drawn.
    expect(await within(dialog).findByRole('button', { name: strings['ssh.set'] }, { timeout: 8000 })).toBeDisabled();
    expect(within(dialog).getByText(strings['ssh.pendingTitle'])).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: strings['action.checkAgain'] })).toBeEnabled();
    expect(within(dialog).queryByLabelText(strings['ssh.field'])).toBeNull();
    expect(within(dialog).queryByRole('button', { name: strings['ssh.save'] })).toBeNull();
  }, 40000);

  it('a failed save banner can be hidden', async () => {
    await saveKey('sshFailsThenHeld', 'set');
    const failed = strings['ssh.failed'].replace('{{name}}', 'atlas');
    expect(await screen.findByText(failed)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Hide this note' }));
    await waitFor(() => expect(screen.queryByText(failed)).toBeNull());
  }, 40000);
});
