// New webhook: once it is made, dropping the shown-once secret (a hidden page, the lock) never brings the filled form
// and its Create back; a second press would make a second webhook.
import { describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };

describe('new webhook: after the secret is dropped', () => {
  it('a hidden page drops the secret, and the drawer offers the webhook, never Create again', async () => {
    await renderPage(page, { path: '/mail/hooks?new=1' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['hook.add']) }, WAIT);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['hook.url'] }), 'https://hooks.example.test/in');
    const create = within(d).getByRole('button', { name: strings['hook.create'] });
    await waitFor(() => expect(create.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await userEvent.click(create);
    await within(d).findByText(strings['hook.secret'], undefined, WAIT);
    await act(async () => {
      window.dispatchEvent(new Event('pagehide'));
      await new Promise((r) => setTimeout(r, 0));
    });
    await within(d).findByText(strings['hook.secretWiped'], undefined, WAIT);
    expect(within(d).queryByRole('button', { name: strings['hook.create'] })).toBeNull();
    expect(within(d).queryByRole('textbox', { name: strings['hook.url'] })).toBeNull();
    expect(within(d).getByRole('button', { name: strings['hook.openToRotate'] })).toBeInTheDocument();
    cleanup();
  });
});
