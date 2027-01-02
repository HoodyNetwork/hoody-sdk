// Keys > SSH keys: every computer is one row with its key's name and date and one button. The button opens the window with
// the command, the key and the box for another; Remove stands there and still asks first before anything is sent.
import { describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld } from '@core';
import page from './page';
import { sent } from './fixtures';
import strings from './strings.en.json';
import { askSshRemove, findSshReplace, openSshField, SSH_PATH } from './testSsh';

const openSsh = (opts: Parameters<typeof renderPage>[1] = {}) => renderPage(page, { path: SSH_PATH, ...opts });

describe('keys: the SSH list', () => {
  it('a row holds the computer, its key with its date and one button; the window has the command and Remove, which only asks', async () => {
    const before = sent.setSsh;
    await openSsh();
    const row = (await findSshReplace()).closest('li')!;
    expect(within(row).getByRole('link', { name: 'atlas' })).toBeInTheDocument();
    expect(within(row).getByText('ana@laptop')).toBeInTheDocument();
    expect(within(row).getByText('Added Sep 14, 2026')).toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: strings['ssh.remove'] })).toBeNull();
    // Pressing Remove only asks; nothing is sent before the confirm.
    const ask = await askSshRemove();
    expect(document.querySelector('[data-hub-overlay="keys-ssh"]')?.textContent).toContain('ssh atlas.ssh.cloud.example');
    expect(within(ask).getByRole('button', { name: strings['ssh.rmGo'] })).toBeInTheDocument();
    expect(sent.setSsh).toBe(before);
  }, 30000);

  it('in one realm the list names it and shows every realm at a press', async () => {
    const setRealm = vi.fn();
    const realm = fixtureWorld.realms[0]!.id;
    await openSsh({ realm, shell: { realms: [], realmId: realm, computers: [], setRealm } });
    await findSshReplace();
    const all = screen.getByRole('button', { name: strings['band.showAll'] });
    expect(all.closest('p')!.textContent).toMatch(/^Only computers of (?!\[object)\S.*\. /);
    await userEvent.click(all);
    expect(setRealm).toHaveBeenCalledWith('all');
  }, 30000);

  it('after a save the window closes and the row shows the new key', async () => {
    await openSsh();
    await userEvent.click(await openSshField('set', 'cedar'));
    await userEvent.paste('ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFakeFixtureKeyOnly0000000000000000000000009 me@cedar');
    await userEvent.click(screen.getByRole('button', { name: strings['ssh.save'] }));
    const row = (await findSshReplace('cedar')).closest('li')!;
    expect(within(row).getByText('me@cedar')).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector('[data-hub-overlay="keys-ssh"] textarea')).toBeNull());
  }, 30000);

  it('the computer is a link that names its server on focus (kit ComputerLink)', async () => {
    const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
    await openSsh({ shell: { realms: [], realmId: 'all', computers: [{ id: atlas.id, name: 'atlas', server: { name: 'Bright Lynx', city: 'Denver' } }] } });
    const name = await screen.findByRole('link', { name: 'atlas' }, { timeout: 8000 });
    // Read with the link from the start, and on its card once the keyboard's focus rests on it.
    expect(name).toHaveAccessibleDescription(expect.stringMatching(/Denver.*Bright Lynx/));
    expect(screen.queryByText('Denver')).toBeNull();
    await userEvent.keyboard('{F8}');
    act(() => name.focus());
    expect(await screen.findByText('Denver')).toBeInTheDocument();
    expect(screen.getByText('Bright Lynx')).toBeInTheDocument();
  }, 30000);

  it('Change opens the window of its computer and hands the field the focus; Cancel comes before the save, as in every form', async () => {
    await openSsh();
    const field = await openSshField('replace');
    expect(screen.getByRole('dialog', { name: strings['ssh.title'].replace('{{name}}', 'atlas') })).toContainElement(field);
    expect(field).toHaveFocus();
    const cancel = screen.getByRole('button', { name: strings['ssh.cancel'] });
    const save = screen.getByRole('button', { name: strings['ssh.saveReplace'] });
    expect(cancel.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }, 30000);

  // A removed or replaced key works a little longer: said before the press, as the computer's page does.
  it('the question before removing says that the key works a little longer', async () => {
    await openSsh();
    await findSshReplace();
    expect(await askSshRemove()).toHaveTextContent('It takes about a minute, sometimes longer, until the key stops working.');
  }, 30000);

  it('so does the form that replaces one', async () => {
    await openSsh();
    await userEvent.click(await findSshReplace());
    expect(await screen.findByText('The old key still works for about a minute after you save, sometimes longer.', undefined, { timeout: 15000 })).toBeInTheDocument();
  }, 30000);
});
