// The SSH key help (now kit/forms/SshKeyHelp, tested there for its steps and the key made in the browser) as
// Computers uses it: offered in the SSH key drawer, and the browser's system picked first.
import { within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen as pageScreen, userEvent as pageUser } from '@app/testing';
import { interpolate } from '@kit';
import { guessKeyOs } from './parts/SshKeyHelp';
import { sshKeySends } from './fixtures';
import page from './page';
import strings from './strings.en.json';
import kitSsh from '@kit/forms/SshKeyHelp.strings.en.json';

describe('computers: help to make an SSH key', () => {
  it('the system is guessed from the browser, Linux when unknown', () => {
    expect(guessKeyOs('Win32')).toBe('windows');
    expect(guessKeyOs('MacIntel')).toBe('mac');
    expect(guessKeyOs('Linux x86_64')).toBe('linux');
    expect(guessKeyOs('')).toBe('linux');
  });

  it('the SSH key drawer offers the help', async () => {
    await renderPage(page, { path: '/computers?sel=borealis.00b2&tab=connect' });
    const btn = await pageScreen.findByRole('button', { name: /^(Replace key|Add a key)$/ }, { timeout: 8000 });
    await pageUser.click(btn);
    const d = await pageScreen.findByRole('dialog', { name: interpolate(strings['sshd.title'], { name: 'borealis' }) });
    expect(within(d).getByRole('button', { name: kitSsh['sshhelp.title'] })).toBeInTheDocument();
  });
  // The download puts the public key in the field; nothing is sent before the form's own save.
  describe('after the download', () => {
    const useIn = async (d: HTMLElement) => {
      const title = () => within(d).getByRole('button', { name: kitSsh['sshhelp.title'] });
      await pageUser.click(title());
      await pageUser.click(within(d).getByRole('button', { name: kitSsh['sshhelp.make.go'] }));
      await pageUser.click(await within(d).findByRole('button', { name: kitSsh['sshhelp.made.download'] }));
      expect(within(d).getByText(kitSsh['sshhelp.saved.used'])).toBeInTheDocument();
      expect(title()).toHaveAttribute('aria-expanded', 'true');
    };
    const stubUrl = () => vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:fixture'), revokeObjectURL: vi.fn() }));

    it('the SSH key drawer has the key in its field and the help at its last step', async () => {
      stubUrl();
      try {
        await renderPage(page, { path: '/computers?sel=borealis.00b2&tab=connect' });
        await pageUser.click(await pageScreen.findByRole('button', { name: /^(Replace key|Add a key)$/ }, { timeout: 8000 }));
        const d = await pageScreen.findByRole('dialog', { name: interpolate(strings['sshd.title'], { name: 'borealis' }) });
        const sends = sshKeySends.length;
        await useIn(d);
        const field = within(d).getByLabelText<HTMLTextAreaElement>(strings['sshd.field']);
        const line = field.value;
        expect(line).toMatch(/^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5\S+ hoody-borealis-[a-z0-9]{4}$/);
        // Nothing was sent, and the commands wait for the save.
        expect(sshKeySends).toHaveLength(sends);
        expect(within(d).queryByRole('radiogroup')).toBeNull();
        await pageUser.click(within(d).getByRole('button', { name: strings['sshd.save'] }));
        // Saved: the drawer stays and shows how to connect with that file, under the line that says so.
        const said = await within(d).findByText(interpolate(kitSsh['sshhelp.done'], { computer: 'borealis' }));
        await vi.waitFor(() => expect(said.closest('p')).toHaveFocus(), { timeout: 8000 });
        expect(sshKeySends).toHaveLength(sends + 1);
        expect(JSON.stringify(sshKeySends.at(-1)?.body)).toContain(line.split(' ')[1]);
        expect(within(d).getByRole('radiogroup', { name: kitSsh['sshhelp.os'] })).toBeInTheDocument();
        expect(d.textContent).toContain(line.split(' ')[2]);
        expect(within(d).queryByRole('button', { name: strings['sshd.save'] })).toBeNull();
        await pageUser.click(within(d).getByRole('button', { name: strings['sshd.done'] }));
        await vi.waitFor(() => expect(pageScreen.queryByRole('dialog', { name: interpolate(strings['sshd.title'], { name: 'borealis' }) })).toBeNull(), { timeout: 8000 });
      } finally {
        vi.unstubAllGlobals();
      }
    }, 40000);

    it('a key pasted by hand still closes the drawer once it is saved', async () => {
      await renderPage(page, { path: '/computers?sel=borealis.00b2&tab=connect' });
      await pageUser.click(await pageScreen.findByRole('button', { name: /^(Replace key|Add a key)$/ }, { timeout: 8000 }));
      const d = await pageScreen.findByRole('dialog', { name: interpolate(strings['sshd.title'], { name: 'borealis' }) });
      await pageUser.click(within(d).getByLabelText(strings['sshd.field']));
      await pageUser.paste('ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIIeWgk0NqcsBos3j2bM4U3Xpses/AuBLHQuHNq5lveFW me@laptop');
      await pageUser.click(within(d).getByRole('button', { name: strings['sshd.save'] }));
      await vi.waitFor(() => expect(pageScreen.queryByRole('dialog', { name: interpolate(strings['sshd.title'], { name: 'borealis' }) })).toBeNull(), { timeout: 8000 });
    }, 40000);

    it('the create drawer has the key in its field and the help at its last step', async () => {
      stubUrl();
      try {
        await renderPage(page);
        await pageUser.click((await pageScreen.findAllByRole('button', { name: strings['action.get'] }, { timeout: 8000 }))[0] as HTMLElement);
        const d = await pageScreen.findByRole('dialog');
        await pageUser.click(within(d).getByRole('button', { name: new RegExp(strings['create.more'] ?? 'More') }));
        await useIn(d);
        expect(within(d).getByLabelText<HTMLTextAreaElement>(strings['create.ssh']).value).toMatch(/^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5\S+ hoody-/);
        // This form closes once the computer is made, so its help holds the steps for the file.
        expect(within(d).getByText(interpolate(kitSsh['sshhelp.save.closes'], { button: strings['create.go'] }))).toBeInTheDocument();
        expect(within(d).getByRole('radiogroup', { name: kitSsh['sshhelp.os'] })).toBeInTheDocument();
      } finally {
        vi.unstubAllGlobals();
      }
    }, 40000);
  });
});
