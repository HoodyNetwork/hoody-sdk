// Keys > SSH key: the computer, its key, the connect line and the quiet Remove row sit in one kit SettingGroup;
// Replace sits on the key's row, and Remove still asks first in the confirm dialog before anything is sent.
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import { fixtureWorld } from '@core';
import page from './page';
import strings from './strings.en.json';

const openSsh = async (opts: Parameters<typeof renderPage>[1] = {}) => {
  await renderPage(page, opts);
  await userEvent.click(await screen.findByRole('tab', { name: new RegExp(strings['tab.ssh']) }));
};

describe('keys: the SSH tab rows', () => {
  it('the rows are one setting group, Replace on the key row, and quiet Remove inside the same group', async () => {
    await openSsh();
    const replace = await screen.findByRole('button', { name: strings['ssh.replace'] }, { timeout: 8000 });
    const group = screen.getByRole('group', { name: strings['ssh.group'] });
    expect(group).toContainElement(replace);
    expect(within(group).getByText(strings['ssh.current'])).toBeInTheDocument();
    const remove = within(group).getByRole('button', { name: strings['ssh.remove'] });
    expect(remove.closest('[data-sg-tone="danger"]')).toBeNull();
    // Pressing Remove only asks; nothing is sent before the confirm.
    await userEvent.click(remove);
    expect(await screen.findByRole('button', { name: strings['ssh.rmGo'] })).toBeInTheDocument();
  }, 30000);

  it('the computer row is a link that names its server on focus (kit ComputerLink)', async () => {
    const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
    await openSsh({ shell: { realms: [], realmId: 'all', computers: [{ id: atlas.id, name: 'atlas', server: { name: 'Bright Lynx', city: 'Denver' } }] } });
    const name = await screen.findByRole('link', { name: 'atlas' }, { timeout: 8000 });
    // A key first: React Aria shows a tip on focus only while the keyboard is the input in use, and Shift alone does not count.
    await userEvent.keyboard('{F8}');
    act(() => name.focus());
    expect([...(await screen.findByRole('tooltip')).querySelectorAll('bdi')].map((b) => b.textContent)).toEqual(['Bright Lynx', 'Denver']);
  }, 30000);

  it('while the key is being replaced, Remove is out of the way', async () => {
    await openSsh();
    await userEvent.click(await screen.findByRole('button', { name: strings['ssh.replace'] }, { timeout: 8000 }));
    expect(screen.getByRole('textbox', { name: new RegExp(strings['ssh.field']) })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['ssh.remove'] })).toBeNull();
  }, 30000);

  it('Replace hands the focus to the key field; Cancel comes before the save, as in every form', async () => {
    await openSsh();
    await userEvent.click(await screen.findByRole('button', { name: strings['ssh.replace'] }, { timeout: 8000 }));
    const field = screen.getByRole('textbox', { name: new RegExp(strings['ssh.field']) });
    expect(field).toHaveFocus();
    const cancel = screen.getByRole('button', { name: strings['ssh.cancel'] });
    const save = screen.getByRole('button', { name: strings['ssh.saveReplace'] });
    expect(cancel.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }, 30000);
});
