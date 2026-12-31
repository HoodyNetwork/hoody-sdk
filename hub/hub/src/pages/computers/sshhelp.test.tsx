// The SSH key help (now kit/forms/SshKeyHelp, tested there for its steps and the key made in the browser) as
// Computers uses it: offered in the SSH key drawer, and the browser's system picked first.
import { within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen as pageScreen, userEvent as pageUser } from '@app/testing';
import { interpolate } from '@kit';
import { toPlace } from './create.testkit';
import { guessKeyOs } from './parts/SshKeyHelp';
import { sshKeySends } from './fixtures';
import page from './page';
import { openKeyWindow } from './ssh.testing';
import strings from './strings.en.json';
import kitSsh from '@kit/forms/SshKeyHelp.strings.en.json';

// The sample list shows the key last saved: each case starts without one.
beforeEach(() => { sshKeySends.length = 0; });

describe('computers: help to make an SSH key', () => {
  it('the system is guessed from the browser, Linux when unknown', () => {
    expect(guessKeyOs('Win32')).toBe('windows');
    expect(guessKeyOs('MacIntel')).toBe('mac');
    expect(guessKeyOs('Linux x86_64')).toBe('linux');
    expect(guessKeyOs('')).toBe('linux');
  });

  it('the SSH key drawer offers the help', async () => {
    await renderPage(page, { path: '/computers?sel=borealis.00b2&tab=connect' });
    const d = await openKeyWindow('borealis');
    expect(within(d).getByRole('button', { name: kitSsh['sshhelp.title'] })).toBeInTheDocument();
  });
  // The download puts the public key in the field; nothing is sent before the form's own save.
  describe('after the download', () => {
    // `folded`: the key window folds the help behind its question; New computer's second step shows it open.
    const useIn = async (d: HTMLElement, folded = true) => {
      const title = () => within(d).getByRole('button', { name: kitSsh['sshhelp.title'] });
      if (folded) await pageUser.click(title());
      await pageUser.click(within(d).getByRole('button', { name: kitSsh['sshhelp.make.go'] }));
      await pageUser.click(await within(d).findByRole('button', { name: kitSsh['sshhelp.made.download'] }));
      expect(within(d).getByText(kitSsh['sshhelp.saved.used'])).toBeInTheDocument();
      if (folded) expect(title()).toHaveAttribute('aria-expanded', 'true');
    };
    const stubUrl = () => vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:fixture'), revokeObjectURL: vi.fn() }));

    it('the SSH key drawer has the key in its field and the help at its last step', async () => {
      stubUrl();
      try {
        await renderPage(page, { path: '/computers?sel=borealis.00b2&tab=connect' });
        const d = await openKeyWindow('borealis');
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
      const d = await openKeyWindow('borealis');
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
        await pageUser.click(within(d).getByRole('button', { name: strings['create.changeAll'] }));
        await toPlace(d, strings['create.ssh']);
        await useIn(d, false);
        expect(within(d).getByRole<HTMLTextAreaElement>('textbox', { name: strings['create.ssh'] }).value).toMatch(/^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5\S+ hoody-/);
        // This form closes once the computer is made, so its help holds the steps for the file.
        expect(within(d).getByText(interpolate(kitSsh['sshhelp.save.closes'], { button: strings['create.go'] }))).toBeInTheDocument();
        expect(within(d).getByRole('radiogroup', { name: kitSsh['sshhelp.os'] })).toBeInTheDocument();
      } finally {
        vi.unstubAllGlobals();
      }
    }, 40000);
  });
});
