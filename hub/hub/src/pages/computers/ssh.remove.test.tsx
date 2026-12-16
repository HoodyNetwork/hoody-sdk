// Removing a computer's SSH key sends ssh_public_key: null, the API's only way to clear it: an empty string is a 400
// there, so a removal sent as '' never removed anything.
// The fixtures refuse an empty key as the API does (fixtures.ts sshKeyBodyProblem).
import { within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import { interpolate } from '@kit';
import { sshKeySends } from './fixtures';
import { routes } from './routes';
import page from './page';
import strings from './strings.en.json';

// The kit's untouched-form line (kit/forms/forms.strings.en.json form.noChanges).
const NO_CHANGES = 'No changes yet.';
const KEY = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIH0fixturefixturefixturefixturefixturefixtur ada@laptop';

beforeEach(() => {
  sshKeySends.length = 0;
});

async function openSsh(name: string, sel: string, opts: Record<string, unknown> = {}) {
  await renderPage(page, { path: `/computers?sel=${sel}&tab=connect`, ...opts });
  await userEvent.click(await screen.findByRole('button', { name: /^(Replace key|Add a key)$/ }, { timeout: 8000 }));
  return screen.findByRole('dialog', { name: interpolate(strings['sshd.title'], { name }) });
}

describe('computers: removing an SSH key', () => {
  it('Remove key asks first, then sends null (never an empty string), and the removal goes through', async () => {
    const d = await openSsh('atlas', 'atlas.00a1');
    await userEvent.click(within(d).getByRole('button', { name: strings['sshd.remove'] }));
    // A question in its own dialog, not a mode of the drawer: nothing is sent until it is confirmed.
    const ask = await screen.findByRole('alertdialog', { name: strings['sshd.removeTitle'] });
    expect(within(ask).getByText(interpolate(strings['sshd.removeBody'], { name: 'atlas' }))).toBeInTheDocument();
    expect(sshKeySends).toHaveLength(0);
    await userEvent.click(within(ask).getByRole('button', { name: strings['sshd.removeGo'] }));
    await waitFor(() => expect(sshKeySends).toHaveLength(1));
    expect(sshKeySends[0]).toEqual({ path: expect.stringMatching(/^\/computers\/[^/]+$/), body: { ssh_public_key: null } });
    // Done: the drawer closes (a refused removal would keep it open with its error).
    await waitFor(() => expect(screen.queryByRole('dialog', { name: interpolate(strings['sshd.title'], { name: 'atlas' }) })).toBeNull(), { timeout: 4000 });
  });

  it('a key added or replaced is sent trimmed, as the key itself', async () => {
    const d = await openSsh('atlas', 'atlas.00a1');
    await userEvent.type(within(d).getByRole('textbox', { name: strings['sshd.field'] }), `  ${KEY}  `);
    await userEvent.click(within(d).getByRole('button', { name: /^(Replace key|Save key)$/ }));
    await waitFor(() => expect(sshKeySends).toHaveLength(1));
    expect(sshKeySends[0]?.body).toEqual({ ssh_public_key: KEY });
  });

  it('Cancel in the question sends nothing and keeps the drawer', async () => {
    const d = await openSsh('atlas', 'atlas.00a1');
    await userEvent.click(within(d).getByRole('button', { name: strings['sshd.remove'] }));
    const ask = await screen.findByRole('alertdialog', { name: strings['sshd.removeTitle'] });
    await userEvent.click(within(ask).getByRole('button', { name: /^Cancel$/i }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(sshKeySends).toHaveLength(0);
    expect(screen.getByRole('dialog', { name: interpolate(strings['sshd.title'], { name: 'atlas' }) })).toBeInTheDocument();
  });

  it('the untouched form says why the save is off, and the current key shows its type and comment', async () => {
    const d = await openSsh('atlas', 'atlas.00a1');
    const save = within(d).getByRole('button', { name: /^(Replace key|Save key)$/ });
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(save).toHaveAccessibleDescription(strings['sshd.needKey']);
    expect(within(d).getByText(strings['sshd.currentLabel'], { selector: 'dt, dt *' })).toBeInTheDocument();
  });
});


describe('computers: the SSH drawer while a change is out', () => {
  const footer = (d: HTMLElement) => d.querySelector('footer')?.textContent ?? '';
  async function confirmRemove(d: HTMLElement) {
    await userEvent.click(within(d).getByRole('button', { name: strings['sshd.remove'] }));
    const ask = await screen.findByRole('alertdialog', { name: strings['sshd.removeTitle'] });
    await userEvent.click(within(ask).getByRole('button', { name: strings['sshd.removeGo'] }));
    await waitFor(() => expect(sshKeySends).toHaveLength(1));
  }

  it('a held removal: the footer never says "No changes yet." (the body says it may have gone through)', async () => {
    const d = await openSsh('atlas', 'atlas.00a1', { state: 'pendingOps' });
    await confirmRemove(d);
    const dd = await screen.findByRole('dialog', { name: interpolate(strings['sshd.title'], { name: 'atlas' }) });
    // Held: the body's held note replaces the form.
    await waitFor(() => expect(within(dd).queryByRole('textbox', { name: strings['sshd.field'] })).toBeNull(), { timeout: 8000 });
    expect(footer(dd)).not.toContain(NO_CHANGES);
    expect(footer(dd)).not.toContain(strings['sshd.needKey']);
    for (const b of within(dd).queryAllByRole('button', { name: /^(Replace key|Save key)$/ })) expect(b).not.toHaveAccessibleDescription(NO_CHANGES);
  }, 40000);

  it('a removal in flight: no "Paste a public key." beside Saving, and the field is locked so no draft is lost', async () => {
    const d = await openSsh('atlas', 'atlas.00a1', { rules: [reply(routes.setSshKey, (r) => (sshKeySends.push({ path: r.path, body: r.body }), answers.slow({}, 2500)))] });
    await confirmRemove(d);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(footer(d)).not.toContain(strings['sshd.needKey']);
    expect(footer(d)).not.toContain(NO_CHANGES);
    expect(within(d).getByRole('textbox', { name: strings['sshd.field'] })).toBeDisabled();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: interpolate(strings['sshd.title'], { name: 'atlas' }) })).toBeNull(), { timeout: 8000 });
  }, 40000);
});
