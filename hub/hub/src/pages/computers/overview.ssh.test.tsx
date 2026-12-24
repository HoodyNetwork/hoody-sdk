// The Overview's SSH row sets SSH up where the address is read: without a key the button that adds one stands beside the
// address and opens the same window as the menu's "SSH key…"; with a key the row gives the ready command, says the key is
// set and leads to where it is managed. Who may not change a key gets no button and reads that none is set.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { interpolate } from '@kit';
import page from './page';
import strings from './strings.en.json';

const status = async () => {
  await screen.findByRole('heading', { name: strings['ov.status'] }, { timeout: 8000 });
  return screen.getByRole('group', { name: strings['ov.status'] });
};
const valueOf = (scope: HTMLElement, label: string) => within(scope).getByText(label, { selector: 'dt' }).nextElementSibling as HTMLElement;

describe('computers: the SSH row of the Overview', () => {
  it('no key: the address with its copy sign, and "Add SSH key" opens the SSH key window', async () => {
    await renderPage(page, { path: '/computers?sel=borealis.00b2' });
    const s = await status();
    expect(valueOf(s, strings['ov.sshAddress'])).toHaveTextContent('borealis.ssh.cloud.example');
    expect(within(s).getByRole('button', { name: interpolate(strings['copy.what'], { what: strings['ov.sshAddress'] }) })).toBeInTheDocument();
    // The button says it: no "Not set" beside it, and no command that would be refused.
    expect(within(s).queryByText(strings['ssh.key.off'])).toBeNull();
    expect(within(s).queryByText(strings['ov.sshCommand'])).toBeNull();
    await userEvent.click(within(s).getByRole('button', { name: strings['ov.sshAdd'] }));
    expect(await screen.findByRole('dialog', { name: interpolate(strings['sshd.title'], { name: 'borealis' }) })).toBeInTheDocument();
  }, 40000);

  it('a key: the ready command with its copy sign, "Set" and "Manage key"', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    const s = await status();
    expect(valueOf(s, strings['ov.sshCommand'])).toHaveTextContent(/^ssh atlas\.ssh\.cloud\.example$/);
    expect(within(s).getByRole('button', { name: interpolate(strings['copy.what'], { what: strings['ov.sshCommand'] }) })).toBeInTheDocument();
    expect(valueOf(s, strings['ssh.fact.key'])).toHaveTextContent(strings['ssh.key.on']);
    expect(within(s).getByRole('button', { name: strings['ssh.key.manage'] })).toBeInTheDocument();
    expect(within(s).queryByRole('button', { name: strings['ov.sshAdd'] })).toBeNull();
  }, 40000);

  it('a sign-in that may not change keys: no button, and the row says that no key is set', async () => {
    await renderPage(page, { state: 'noRealmLimited', realm: 'all', path: '/computers?sel=borealis.00b2' });
    const s = await status();
    expect(valueOf(s, strings['ssh.fact.key'])).toHaveTextContent(strings['ssh.key.off']);
    expect(within(s).queryByRole('button', { name: strings['ov.sshAdd'] })).toBeNull();
  }, 40000);

  it('a sign-in that may not change keys, on a computer with a key: the command and "Set", no way to Keys or to a new key', async () => {
    await renderPage(page, { state: 'noRealmLimited', realm: 'all', path: '/computers?sel=atlas.00a1' });
    const s = await status();
    expect(valueOf(s, strings['ov.sshCommand'])).toHaveTextContent(/^ssh atlas\.ssh\.cloud\.example$/);
    expect(valueOf(s, strings['ssh.fact.key'])).toHaveTextContent(strings['ssh.key.on']);
    expect(within(s).queryByRole('button', { name: strings['ssh.key.manage'] })).toBeNull();
    expect(within(s).queryByRole('button', { name: strings['ssh.key.replace'] })).toBeNull();
  }, 40000);
});

describe('computers: the SSH key on the Connect tab', () => {
  const tab = () => screen.findByRole('tab', { name: strings['tab.connect'], selected: true }, { timeout: 8000 });

  it('a sign-in that may change keys: "Manage key" and "Replace key"', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=connect' });
    await tab();
    expect(await screen.findByRole('button', { name: strings['ssh.key.manage'] }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['ssh.key.replace'] })).toBeInTheDocument();
  }, 40000);

  it('a sign-in that may not change keys: neither, for the Keys page would only turn it away', async () => {
    await renderPage(page, { state: 'noRealmLimited', realm: 'all', path: '/computers?sel=atlas.00a1&tab=connect' });
    await tab();
    // The key's row says who can change it, so the missing buttons are no page still loading.
    expect(await screen.findByText(interpolate(strings['ssh.key.owner'], { name: 'atlas' }), {}, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['ssh.key.manage'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['ssh.key.replace'] })).toBeNull();
  }, 40000);
});
